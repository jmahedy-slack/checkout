import { logger } from '../utils/logger.js';
import { defaultOrderRepository, OrderRepository } from './order.repository.js';
import type { CreateOrderInput, Order } from './order.types.js';

export class OrderService {
  constructor(private readonly repository: OrderRepository = defaultOrderRepository) {}

  createOrder(input: CreateOrderInput, requestId: string): Order {
    const orderId = this.repository.nextOrderId();
    const order: Order = {
      orderId,
      customerId: input.customerId,
      items: input.items,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };

    this.repository.create(order);

    logger.info('order_created', {
      request_id: requestId,
      order_id: orderId,
    });

    return order;
  }

  reset(): void {
    this.repository.reset();
  }
}

export const orderService = new OrderService();
