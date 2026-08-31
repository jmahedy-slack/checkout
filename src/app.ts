import express from 'express';
import { checkoutController } from './checkout/checkout.controller.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { inventoryService } from './inventory/inventory.service.js';

export function createApp() {
  const app = express();

  app.use(express.json());
  app.use(requestIdMiddleware);

  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      service: 'order-service',
    });
  });

  app.get('/inventory', (_req, res) => {
    res.json({ products: inventoryService.getSnapshot() });
  });

  app.post('/checkout', checkoutController.checkout);

  app.use(errorHandler);

  return app;
}
