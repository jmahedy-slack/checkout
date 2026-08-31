import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { InventoryRepository } from '../src/inventory/inventory.repository.js';
import { InventoryService, inventoryService } from '../src/inventory/inventory.service.js';
import { skuLockManager } from '../src/inventory/sku-lock.manager.js';
import { OrderRepository } from '../src/orders/order.repository.js';
import { OrderService } from '../src/orders/order.service.js';
import { CheckoutService } from '../src/checkout/checkout.service.js';
import type { Express } from 'express';

describe('CheckoutService', () => {
  let checkout: CheckoutService;

  beforeEach(() => {
    skuLockManager.reset();
    const inventoryRepo = new InventoryRepository();
    const orderRepo = new OrderRepository();
    checkout = new CheckoutService(
      new InventoryService(inventoryRepo),
      new OrderService(orderRepo),
    );
  });

  it('completes a successful checkout', async () => {
    const result = await checkout.checkout(
      {
        customerId: 'demo-customer-001',
        items: [{ sku: 'NW-DEO-REFILL-50', quantity: 1 }],
      },
      'req-success',
    );

    expect(result.status).toBe('confirmed');
    expect(result.orderId).toMatch(/^WW-/);
  });

  it('rejects checkout when inventory is insufficient', async () => {
    await expect(
      checkout.checkout(
        {
          customerId: 'demo-customer-001',
          items: [{ sku: 'NW-DEO-REFILL-50', quantity: 1000 }],
        },
        'req-insufficient',
      ),
    ).rejects.toThrow(/Insufficient inventory/);
  });

  it('supports multiple products in one checkout', async () => {
    const result = await checkout.checkout(
      {
        customerId: 'demo-customer-001',
        items: [
          { sku: 'NW-DEO-REFILL-50', quantity: 1 },
          { sku: 'NW-BUNDLE-CARE', quantity: 1 },
        ],
      },
      'req-multi',
    );

    expect(result.status).toBe('confirmed');
  });

  it('rejects invalid SKU', async () => {
    await expect(
      checkout.checkout(
        {
          customerId: 'demo-customer-001',
          items: [{ sku: 'INVALID', quantity: 1 }],
        },
        'req-invalid-sku',
      ),
    ).rejects.toThrow(/Unknown SKU/);
  });

  it('rejects invalid request payloads', async () => {
    await expect(
      checkout.checkout({ customerId: '', items: [] }, 'req-invalid'),
    ).rejects.toThrow(/customerId is required|items must be a non-empty array/);
  });

  it('creates unique order IDs across checkouts', async () => {
    const first = await checkout.checkout(
      {
        customerId: 'demo-customer-001',
        items: [{ sku: 'NW-SHAMPOO-75', quantity: 1 }],
      },
      'req-order-1',
    );
    const second = await checkout.checkout(
      {
        customerId: 'demo-customer-001',
        items: [{ sku: 'NW-SHAMPOO-75', quantity: 1 }],
      },
      'req-order-2',
    );

    expect(first.orderId).not.toBe(second.orderId);
  });

  it('handles campaign-level concurrent checkout requests for one SKU', async () => {
    const requests = Array.from({ length: 30 }, (_, index) =>
      checkout.checkout(
        {
          customerId: `demo-customer-${index}`,
          items: [{ sku: 'NW-DEO-REFILL-50', quantity: 1 }],
        },
        `req-concurrent-${index}`,
      ),
    );

    const results = await Promise.all(requests);
    expect(results.every((result) => result.status === 'confirmed')).toBe(true);
  });
});

describe('HTTP API', () => {
  let app: Express;

  beforeEach(() => {
    inventoryService.reset();
    app = createApp();
  });

  it('returns health status', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'healthy', service: 'order-service' });
    expect(response.body.max_reservation_queue).toBeGreaterThanOrEqual(0);
  });

  it('accepts checkout over HTTP', async () => {
    const response = await request(app).post('/checkout').send({
      customerId: 'demo-customer-001',
      items: [{ sku: 'NW-DEO-NAT-50', quantity: 1 }],
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ status: 'confirmed' });
  });
});
