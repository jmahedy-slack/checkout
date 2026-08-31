import type { Order } from './order.types.js';

export class OrderRepository {
  private orders = new Map<string, Order>();
  private sequence = 50000;

  create(order: Order): Order {
    this.orders.set(order.orderId, order);
    return order;
  }

  get(orderId: string): Order | undefined {
    return this.orders.get(orderId);
  }

  nextOrderId(): string {
    this.sequence += 1;
    return `WW-${this.sequence}`;
  }

  reset(): void {
    this.orders.clear();
    this.sequence = 50000;
  }
}

export const defaultOrderRepository = new OrderRepository();
