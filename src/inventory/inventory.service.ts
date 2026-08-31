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
   * 2. Re-check availability and decrement under lock (no I/O)
   * 3. Release lock
   * 4. Persist reservation (simulated write latency, not on the lock)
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

        // Decrement under lock with no await. Holding the SKU lock across the
        // persistence delay serialises campaign traffic and trips the 5s timeout.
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

      // Persist after release so other checkouts for this SKU can proceed.
      await delay(RESERVATION_PERSISTENCE_MS);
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
