import type { Request, Response, NextFunction } from 'express';
import {
  CheckoutService,
  CheckoutValidationError,
  checkoutService,
  type CheckoutRequest,
} from './checkout.service.js';
import { InventoryError } from '../inventory/inventory.service.js';

export class CheckoutController {
  constructor(private readonly service: CheckoutService = checkoutService) {}

  checkout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = req.requestId ?? 'unknown';
      const body = req.body as CheckoutRequest;
      const result = await this.service.checkout(body, requestId);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };
}

export const checkoutController = new CheckoutController();

export function mapCheckoutError(error: unknown): { status: number; body: Record<string, string> } {
  if (error instanceof CheckoutValidationError) {
    return { status: 400, body: { error: error.code, message: error.message } };
  }

  if (error instanceof InventoryError) {
    const status = error.code === 'INVALID_SKU' ? 400 : 409;
    return { status, body: { error: error.code, message: error.message, sku: error.sku ?? '' } };
  }

  return { status: 500, body: { error: 'INTERNAL_ERROR', message: 'Unexpected checkout failure' } };
}
