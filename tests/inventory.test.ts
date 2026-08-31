import { describe, it, expect, beforeEach } from 'vitest';
import { InventoryRepository } from '../src/inventory/inventory.repository.js';
import { InventoryService } from '../src/inventory/inventory.service.js';

describe('InventoryService', () => {
  let repository: InventoryRepository;
  let service: InventoryService;

  beforeEach(() => {
    repository = new InventoryRepository();
    service = new InventoryService(repository);
  });

  it('returns availability for a known SKU', () => {
    const result = service.checkAvailability('NW-DEO-REFILL-50', 1, 'test-req');
    expect(result.sufficient).toBe(true);
    expect(result.available).toBe(124);
  });

  it('throws for unknown SKU during validation', () => {
    expect(() =>
      service.validateItems([{ sku: 'UNKNOWN-SKU', quantity: 1 }], 'test-req'),
    ).toThrow(/Unknown SKU/);
  });

  it('throws when inventory is insufficient', () => {
    expect(() =>
      service.validateItems([{ sku: 'NW-DEO-REFILL-50', quantity: 9999 }], 'test-req'),
    ).toThrow(/Insufficient inventory/);
  });

  it('reserves inventory and decrements availability', async () => {
    service.validateItems([{ sku: 'NW-DEO-NAT-50', quantity: 2 }], 'test-req');
    await service.reserveItems([{ sku: 'NW-DEO-NAT-50', quantity: 2 }], 'test-req');
    expect(repository.getAvailable('NW-DEO-NAT-50')).toBe(84);
  });
});
