import { logger } from '../utils/logger.js';
import { delay } from './sku-lock.utils.js';

export interface SkuLockOptions {
  timeoutMs: number;
  requestId: string;
}

export interface SkuLockHandle {
  sku: string;
  lockWaitMs: number;
  release: () => void;
}

interface SkuLockState {
  tail: Promise<void>;
  queueDepth: number;
}

/**
 * SKU-level reservation lock used by inventory-validation-v3.
 * Introduced to prevent overselling during high-volume campaigns by serialising
 * reservation writes per SKU.
 */
export class SkuLockManager {
  private readonly locks = new Map<string, SkuLockState>();
  private activeLocks = 0;

  private getState(sku: string): SkuLockState {
    let state = this.locks.get(sku);
    if (!state) {
      state = { tail: Promise.resolve(), queueDepth: 0 };
      this.locks.set(sku, state);
    }
    return state;
  }

  getQueueDepth(sku: string): number {
    return this.getState(sku).queueDepth;
  }

  getActiveLocks(): number {
    return this.activeLocks;
  }

  async acquire(sku: string, options: SkuLockOptions): Promise<SkuLockHandle> {
    const state = this.getState(sku);
    const enqueuedAt = Date.now();
    state.queueDepth += 1;

    if (state.queueDepth >= 8 || this.activeLocks >= 10) {
      logger.warn('reservation_queue', {
        request_id: options.requestId,
        sku,
        reservation_queue: state.queueDepth,
        active_locks: this.activeLocks,
      });
    }

    let releaseCurrent!: () => void;
    const currentGate = new Promise<void>((resolve) => {
      releaseCurrent = resolve;
    });

    const waitForTurn = state.tail;
    state.tail = waitForTurn.then(() => currentGate);

    try {
      await Promise.race([
        waitForTurn,
        delay(options.timeoutMs).then(() => {
          throw new SkuLockTimeoutError(sku, Date.now() - enqueuedAt);
        }),
      ]);
    } catch (error) {
      state.queueDepth = Math.max(0, state.queueDepth - 1);
      if (error instanceof SkuLockTimeoutError) {
        logger.error('reservation', {
          request_id: options.requestId,
          sku,
          status: 'TIMEOUT',
          lock_wait_ms: error.lockWaitMs,
        });
      }
      throw error;
    }

    const lockWaitMs = Date.now() - enqueuedAt;
    this.activeLocks += 1;

    if (lockWaitMs > 250) {
      logger.warn('reservation', {
        request_id: options.requestId,
        sku,
        lock_wait_ms: lockWaitMs,
      });
    }

    return {
      sku,
      lockWaitMs,
      release: () => {
        state.queueDepth = Math.max(0, state.queueDepth - 1);
        this.activeLocks = Math.max(0, this.activeLocks - 1);
        releaseCurrent();
      },
    };
  }

  reset(): void {
    this.locks.clear();
    this.activeLocks = 0;
  }
}

export class SkuLockTimeoutError extends Error {
  constructor(
    public readonly sku: string,
    public readonly lockWaitMs: number,
  ) {
    super(`inventory reservation timed out for SKU ${sku}`);
    this.name = 'SkuLockTimeoutError';
  }
}

export const skuLockManager = new SkuLockManager();

export const INVENTORY_VALIDATION_TIMEOUT_MS = Number(
  process.env.INVENTORY_VALIDATION_TIMEOUT_MS ?? 5000,
);

/** Simulated reservation persistence latency during campaign traffic. */
export const RESERVATION_PERSISTENCE_MS = Number(
  process.env.RESERVATION_PERSISTENCE_MS ?? 200,
);
