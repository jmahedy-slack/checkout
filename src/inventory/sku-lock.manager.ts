import { logger } from '../utils/logger.js';

export interface SkuLockOptions {
  timeoutMs: number;
  requestId: string;
}

export interface SkuLockHandle {
  sku: string;
  lockWaitMs: number;
  release: () => void;
}

export interface SkuLockQueueSnapshot {
  sku: string;
  queueDepth: number;
}

interface SkuLockState {
  tail: Promise<void>;
  queueDepth: number;
}

/**
 * SKU-level reservation lock used by inventory-validation-v3.
 * Introduced to prevent overselling during high-volume campaigns by serialising
 * reservation writes per SKU.
 *
 * The lock must only cover the in-memory availability check and decrement.
 * Holding it across reservation persistence serialises campaign traffic for a
 * hot SKU and will exceed INVENTORY_VALIDATION_TIMEOUT_MS.
 *
 * Timed-out waiters must unlink themselves from the promise chain. Otherwise
 * `currentGate` never resolves and every later checkout for that SKU 504s.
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
    return this.locks.get(sku)?.queueDepth ?? 0;
  }

  getActiveLocks(): number {
    return this.activeLocks;
  }

  getSnapshot(): SkuLockQueueSnapshot[] {
    return Array.from(this.locks.entries()).map(([sku, state]) => ({
      sku,
      queueDepth: state.queueDepth,
    }));
  }

  getMaxQueueDepth(): number {
    let max = 0;
    for (const state of this.locks.values()) {
      if (state.queueDepth > max) {
        max = state.queueDepth;
      }
    }
    return max;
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

    let unlinked = false;
    const unlink = () => {
      if (unlinked) {
        return;
      }
      unlinked = true;
      state.queueDepth = Math.max(0, state.queueDepth - 1);
      releaseCurrent();
    };

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new SkuLockTimeoutError(sku, Date.now() - enqueuedAt));
      }, options.timeoutMs);
    });

    try {
      await Promise.race([waitForTurn, timeoutPromise]);
    } catch (error) {
      unlink();
      if (error instanceof SkuLockTimeoutError) {
        logger.error('reservation', {
          request_id: options.requestId,
          sku,
          status: 'TIMEOUT',
          lock_wait_ms: error.lockWaitMs,
        });
      }
      throw error;
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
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
        this.activeLocks = Math.max(0, this.activeLocks - 1);
        unlink();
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

/** Simulated reservation write latency during campaign traffic. */
export const RESERVATION_PERSISTENCE_MS = Number(
  process.env.RESERVATION_PERSISTENCE_MS ?? 200,
);
