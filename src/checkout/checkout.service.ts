import { logger } from '../utils/logger.js';
import { InventoryError, InventoryService, SkuLockTimeoutError, inventoryService } from '../inventory/inventory.service.js';
import { OrderService, orderService } from '../orders/order.service.js';

export interface CheckoutItem {
  sku: string;
  quantity: number;
}

export interface CheckoutRequest {
  customerId: string;
  items: CheckoutItem[];
}

export interface CheckoutResponse {
  status: 'confirmed';
  orderId: string;
}

export class CheckoutValidationError extends Error {
  constructor(
    message: string,
    public readonly code: 'INVALID_REQUEST' | 'EMPTY_ITEMS',
  ) {
    super(message);
    this.name = 'CheckoutValidationError';
  }
}

export class CheckoutService {
  constructor(
    private readonly inventory: InventoryService = inventoryService,
    private readonly orders: OrderService = orderService,
  ) {}

  validateRequest(request: CheckoutRequest): void {
    if (!request.customerId || typeof request.customerId !== 'string') {
      throw new CheckoutValidationError('customerId is required', 'INVALID_REQUEST');
    }

    if (!Array.isArray(request.items) || request.items.length === 0) {
      throw new CheckoutValidationError('items must be a non-empty array', 'EMPTY_ITEMS');
    }

    for (const item of request.items) {
      if (!item.sku || typeof item.sku !== 'string') {
        throw new CheckoutValidationError('each item must include a sku', 'INVALID_REQUEST');
      }
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new CheckoutValidationError('each item quantity must be a positive integer', 'INVALID_REQUEST');
      }
    }
  }

  async checkout(request: CheckoutRequest, requestId: string): Promise<CheckoutResponse> {
    const started = Date.now();

    logger.info('checkout_started', {
      request_id: requestId,
      route: '/checkout',
      sku: request.items[0]?.sku,
    });

    this.validateRequest(request);

    try {
      this.inventory.validateItems(request.items, requestId);
      await this.inventory.reserveItems(request.items, requestId);
      const order = this.orders.createOrder(
        {
          customerId: request.customerId,
          items: request.items,
        },
        requestId,
      );

      logger.info('checkout_completed', {
        request_id: requestId,
        order_id: order.orderId,
        checkout_result: 'confirmed',
        duration_ms: Date.now() - started,
      });

      return {
        status: 'confirmed',
        orderId: order.orderId,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown checkout error';
      const stage =
        error instanceof InventoryError || error instanceof SkuLockTimeoutError
          ? 'inventory_validation'
          : 'checkout';

      if (error instanceof SkuLockTimeoutError) {
        logger.error('checkout_failed', {
          request_id: requestId,
          stage: 'inventory_validation',
          error: 'inventory reservation timed out',
          checkout_result: 'failed',
          duration_ms: Date.now() - started,
          sku: error.sku,
        });
        throw new InventoryError('RESERVATION_TIMEOUT', message, error.sku);
      }

      logger.error('checkout_failed', {
        request_id: requestId,
        stage,
        error: message,
        checkout_result: 'failed',
        duration_ms: Date.now() - started,
      });
      throw error;
    }
  }
}

export const checkoutService = new CheckoutService();
