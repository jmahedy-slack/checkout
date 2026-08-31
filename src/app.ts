import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutController } from './checkout/checkout.controller.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { inventoryService } from './inventory/inventory.service.js';

const snakeDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public/snake',
);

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

  app.get(['/snake', '/snake/'], (_req, res) => {
    res.sendFile(path.join(snakeDir, 'index.html'));
  });
  app.use('/snake', express.static(snakeDir));

  app.get('/inventory', (_req, res) => {
    res.json({ products: inventoryService.getSnapshot() });
  });

  app.post('/checkout', checkoutController.checkout);

  app.use(errorHandler);

  return app;
}
