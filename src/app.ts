import express from 'express';
import { checkoutController } from './checkout/checkout.controller.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { inventoryService } from './inventory/inventory.service.js';
import { skuLockManager } from './inventory/sku-lock.manager.js';

export function createApp() {
  const app = express();

  app.use(express.json());
  app.use(requestIdMiddleware);

  app.get('/health', (_req, res) => {
    const maxReservationQueue = skuLockManager.getMaxQueueDepth();
    // Process liveness stays 200 so load balancers are not drained by a hot SKU
    // queue. Checkout saturation is exposed for alerting via the queue depth.
    res.json({
      status: 'healthy',
      service: 'order-service',
      max_reservation_queue: maxReservationQueue,
    });
  });

  app.get('/inventory', (_req, res) => {
    res.json({ products: inventoryService.getSnapshot() });
  });

  app.post('/checkout', checkoutController.checkout);

  app.use(errorHandler);

  return app;
}
