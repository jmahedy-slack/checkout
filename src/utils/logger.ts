export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface LogContext {
  request_id?: string;
  route?: string;
  sku?: string;
  quantity?: number;
  order_id?: string;
  duration_ms?: number;
  inventory_validation_duration_ms?: number;
  reservation_duration_ms?: number;
  checkout_result?: string;
  error?: string;
  stage?: string;
  lock_wait_ms?: number;
  reservation_queue?: number;
  active_locks?: number;
  status?: string;
  [key: string]: string | number | boolean | undefined;
}

function formatContext(context: LogContext): string {
  return Object.entries(context)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ');
}

export function log(level: LogLevel, message: string, context: LogContext = {}): void {
  const timestamp = new Date().toISOString();
  const ctx = formatContext(context);
  const line = ctx ? `${level} ${message} ${ctx}` : `${level} ${message}`;
  console.log(`${timestamp} ${line}`);
}

export const logger = {
  debug: (message: string, context?: LogContext) => log('DEBUG', message, context),
  info: (message: string, context?: LogContext) => log('INFO', message, context),
  warn: (message: string, context?: LogContext) => log('WARN', message, context),
  error: (message: string, context?: LogContext) => log('ERROR', message, context),
};
