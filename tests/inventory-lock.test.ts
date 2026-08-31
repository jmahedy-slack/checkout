import { describe, it, expect, beforeEach } from 'vitest';
import { InventoryRepository } from '../src/inventory/inventory.repository.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { skuLockManager } from '../src/inventory/sku-lock.manager.js';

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
});
