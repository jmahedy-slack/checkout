import type { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger.js';
import { mapCheckoutError } from '../checkout/checkout.controller.js';

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const mapped = mapCheckoutError(error);

  logger.error('request_failed', {
    request_id: req.requestId,
    route: req.path,
    error: error instanceof Error ? error.message : 'unknown_error',
    status: String(mapped.status),
  });

  res.status(mapped.status).json(mapped.body);
}
