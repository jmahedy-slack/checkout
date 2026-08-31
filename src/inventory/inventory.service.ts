import { randomUUID } from 'node:crypto';
import { logger } from '../utils/logger.js';
import { InventoryRepository, defaultInventoryRepository } from './inventory.repository.js';
import type { InventoryCheckResult, ReservationResult } from './inventory.types.js';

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

  reserveItems(
    items: Array<{ sku: string; quantity: number }>,
    requestId: string,
  ): ReservationResult[] {
    const started = Date.now();
    const reservations: ReservationResult[] = [];

    for (const item of items) {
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
      });
    }

    logger.info('reservation_completed', {
      request_id: requestId,
      reservation_duration_ms: Date.now() - started,
    });

    return reservations;
  }

  getSnapshot(): ReturnType<InventoryRepository['listProducts']> {
    return this.repository.listProducts();
  }

  reset(): void {
    this.repository.reset();
  }
}

export class InventoryError extends Error {
  constructor(
    public readonly code: 'INVALID_SKU' | 'INSUFFICIENT_INVENTORY',
    message: string,
    public readonly sku?: string,
  ) {
    super(message);
    this.name = 'InventoryError';
  }
}

export const inventoryService = new InventoryService();
