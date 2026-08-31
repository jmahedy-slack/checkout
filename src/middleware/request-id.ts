import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export function requestIdMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const headerValue = req.header('x-request-id');
  req.requestId = headerValue && headerValue.trim().length > 0 ? headerValue : `ord_${randomUUID()}`;
  next();
}
