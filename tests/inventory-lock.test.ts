import { describe, it, expect, beforeEach } from 'vitest';
import { InventoryRepository } from '../src/inventory/inventory.repository.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { SkuLockTimeoutError, skuLockManager } from '../src/inventory/sku-lock.manager.js';

describe('InventoryService reservation locking', () => {
  let repository: InventoryRepository;
  let service: InventoryService;

  beforeEach(() => {
    repository = new InventoryRepository();
    service = new InventoryService(repository);
    skuLockManager.reset();
  });

  it('reserves inventory under SKU lock without overselling', async () => {
    await service.reserveItemsV3([{ sku: 'NW-DEO-REFILL-50', quantity: 2 }], 'lock-req-1');
    expect(repository.getAvailable('NW-DEO-REFILL-50')).toBe(122);
  });

  it('serialises reservations for the same SKU', async () => {
    const first = service.reserveItemsV3([{ sku: 'NW-DEO-NAT-50', quantity: 1 }], 'lock-req-2');
    const second = service.reserveItemsV3([{ sku: 'NW-DEO-NAT-50', quantity: 1 }], 'lock-req-3');

    await Promise.all([first, second]);
    expect(repository.getAvailable('NW-DEO-NAT-50')).toBe(84);
  });

  it('allows concurrent reservations for different SKUs', async () => {
    await Promise.all([
      service.reserveItemsV3([{ sku: 'NW-DEO-NAT-50', quantity: 1 }], 'lock-req-4'),
      service.reserveItemsV3([{ sku: 'NW-BODY-WASH-250', quantity: 1 }], 'lock-req-5'),
    ]);

    expect(repository.getAvailable('NW-DEO-NAT-50')).toBe(85);
    expect(repository.getAvailable('NW-BODY-WASH-250')).toBe(63);
  });

  it('recovers after a waiter times out instead of poisoning the SKU lock', async () => {
    const holder = await skuLockManager.acquire('NW-DEO-REFILL-50', {
      timeoutMs: 5_000,
      requestId: 'holder',
    });

    await expect(
      skuLockManager.acquire('NW-DEO-REFILL-50', {
        timeoutMs: 40,
        requestId: 'timed-out-waiter',
      }),
    ).rejects.toBeInstanceOf(SkuLockTimeoutError);

    holder.release();

    const recovered = await skuLockManager.acquire('NW-DEO-REFILL-50', {
      timeoutMs: 200,
      requestId: 'after-timeout',
    });
    expect(recovered.lockWaitMs).toBeLessThan(200);
    recovered.release();
  });

  it('does not serialise reservation persistence for a campaign hot SKU', async () => {
    const started = Date.now();
    await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        service.reserveItemsV3(
          [{ sku: 'NW-DEO-REFILL-50', quantity: 1 }],
          `campaign-${index}`,
        ),
      ),
    );

    // 10 serialised 200ms persists would take ~2s. Parallel persist should finish
    // in one persist window plus lock overhead.
    expect(Date.now() - started).toBeLessThan(1000);
    expect(repository.getAvailable('NW-DEO-REFILL-50')).toBe(114);
  });

  it('does not oversell under campaign-level concurrency', async () => {
    const attempts = Array.from({ length: 200 }, (_, index) =>
      service
        .reserveItemsV3([{ sku: 'NW-DEO-REFILL-50', quantity: 1 }], `burst-${index}`)
        .then(() => 'ok' as const)
        .catch((error: unknown) => (error instanceof Error ? error.message : 'error')),
    );

    const results = await Promise.all(attempts);
    const succeeded = results.filter((result) => result === 'ok').length;

    expect(succeeded).toBe(124);
    expect(repository.getAvailable('NW-DEO-REFILL-50')).toBe(0);
  });
});
