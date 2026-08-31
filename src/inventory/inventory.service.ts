import { randomUUID } from 'node:crypto';
import { logger } from '../utils/logger.js';
import { InventoryRepository, defaultInventoryRepository } from './inventory.repository.js';
import type { InventoryCheckResult, ReservationResult } from './inventory.types.js';
import {
  INVENTORY_VALIDATION_TIMEOUT_MS,
  RESERVATION_PERSISTENCE_MS,
  SkuLockTimeoutError,
  skuLockManager,
} from './sku-lock.manager.js';
import { delay } from './sku-lock.utils.js';

export class InventoryService {
  constructor(private readonly repository: InventoryRepository = defaultInventoryRepository) {}

  checkAvailability(
    sku: string,
    quantity: number,
    requestId: string,
  ): InventoryCheckResult {
    const available = this.repository.getAvailable(sku);
    const sufficient = available >= quantity;

    logger.info('inventory_available', {
      request_id: requestId,
      sku,
      quantity: available,
    });

    return {
      sku,
      available,
      requested: quantity,
      sufficient,
    };
  }

  validateItems(
    items: Array<{ sku: string; quantity: number }>,
    requestId: string,
  ): InventoryCheckResult[] {
    const started = Date.now();
    const results: InventoryCheckResult[] = [];

    for (const item of items) {
      const product = this.repository.getProduct(item.sku);
      if (!product) {
        logger.error('inventory_validation_failed', {
          request_id: requestId,
          sku: item.sku,
          error: 'invalid_sku',
        });
        throw new InventoryError('INVALID_SKU', `Unknown SKU: ${item.sku}`, item.sku);
      }

      const result = this.checkAvailability(item.sku, item.quantity, requestId);
      if (!result.sufficient) {
        logger.error('inventory_validation_failed', {
          request_id: requestId,
          sku: item.sku,
          error: 'insufficient_inventory',
        });
        throw new InventoryError(
          'INSUFFICIENT_INVENTORY',
          `Insufficient inventory for SKU ${item.sku}`,
          item.sku,
        );
      }
      results.push(result);
    }

    logger.info('inventory_validation_completed', {
      request_id: requestId,
      inventory_validation_duration_ms: Date.now() - started,
    });

    return results;
  }

  /**
   * inventory-validation-v3
   *
   * Campaign-safe reservation flow:
   * 1. Acquire SKU-level reservation lock
   * 2. Re-check availability under lock
   * 3. Persist reservation (simulated write latency)
   * 4. Decrement available inventory
   * 5. Release lock
   *
   * Added to prevent overselling when multiple checkout requests target the same SKU
   * during high-demand campaigns.
   */
  async reserveItemsV3(
    items: Array<{ sku: string; quantity: number }>,
    requestId: string,
  ): Promise<ReservationResult[]> {
    const started = Date.now();
    const reservations: ReservationResult[] = [];

    for (const item of items) {
      const lock = await skuLockManager.acquire(item.sku, {
        timeoutMs: INVENTORY_VALIDATION_TIMEOUT_MS,
        requestId,
      });

      try {
        const available = this.repository.getAvailable(item.sku);
        if (available < item.quantity) {
          throw new InventoryError(
            'INSUFFICIENT_INVENTORY',
            `Insufficient inventory for SKU ${item.sku}`,
            item.sku,
          );
        }

        // Simulate reservation persistence during campaign traffic.
        await delay(RESERVATION_PERSISTENCE_MS);

        this.repository.reserve(item.sku, item.quantity);
        const reservationId = randomUUID();
        reservations.push({
          sku: item.sku,
          quantity: item.quantity,
          reservationId,
        });

        logger.info('reservation_created', {
          request_id: requestId,
          sku: item.sku,
          quantity: item.quantity,
          lock_wait_ms: lock.lockWaitMs,
        });
      } finally {
        lock.release();
      }
    }

    logger.info('reservation_completed', {
      request_id: requestId,
      reservation_duration_ms: Date.now() - started,
    });

    return reservations;
  }

  async reserveItems(
    items: Array<{ sku: string; quantity: number }>,
    requestId: string,
  ): Promise<ReservationResult[]> {
    return this.reserveItemsV3(items, requestId);
  }

  getSnapshot(): ReturnType<InventoryRepository['listProducts']> {
    return this.repository.listProducts();
  }

  reset(): void {
    this.repository.reset();
    skuLockManager.reset();
  }
}

export class InventoryError extends Error {
  constructor(
    public readonly code: 'INVALID_SKU' | 'INSUFFICIENT_INVENTORY' | 'RESERVATION_TIMEOUT',
    message: string,
    public readonly sku?: string,
  ) {
    super(message);
    this.name = 'InventoryError';
  }
}

export { SkuLockTimeoutError };
export const inventoryService = new InventoryService();
