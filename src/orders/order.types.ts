export interface OrderItem {
  sku: string;
  quantity: number;
}

export interface Order {
  orderId: string;
  customerId: string;
  items: OrderItem[];
  status: 'confirmed';
  createdAt: string;
}

export interface CreateOrderInput {
  customerId: string;
  items: OrderItem[];
}
