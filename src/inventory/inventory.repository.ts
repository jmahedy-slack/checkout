import type { ProductInventory } from './inventory.types.js';

const SEED_PRODUCTS: Array<{ sku: string; name: string; available: number }> = [
  { sku: 'NW-DEO-REFILL-50', name: 'Refillable Deodorant', available: 124 },
  { sku: 'NW-DEO-NAT-50', name: 'Natural Deodorant', available: 86 },
  { sku: 'NW-BODY-WASH-250', name: 'Natural Body Wash', available: 64 },
  { sku: 'NW-SHAMPOO-75', name: 'Shampoo Bar', available: 52 },
  { sku: 'NW-BUNDLE-CARE', name: 'Body Care Bundle', available: 38 },
];

export class InventoryRepository {
  private readonly inventory = new Map<string, ProductInventory>();

  constructor(seed = SEED_PRODUCTS) {
    for (const product of seed) {
      this.inventory.set(product.sku, {
        sku: product.sku,
        name: product.name,
        available: product.available,
        reserved: 0,
      });
    }
  }

  getProduct(sku: string): ProductInventory | undefined {
    return this.inventory.get(sku);
  }

  listProducts(): ProductInventory[] {
    return Array.from(this.inventory.values());
  }

  getAvailable(sku: string): number {
    return this.inventory.get(sku)?.available ?? 0;
  }

  reserve(sku: string, quantity: number): void {
    const product = this.inventory.get(sku);
    if (!product) {
      throw new Error(`Unknown SKU: ${sku}`);
    }
    if (product.available < quantity) {
      throw new Error(`Insufficient inventory for SKU ${sku}`);
    }
    product.available -= quantity;
    product.reserved += quantity;
  }

  reset(seed = SEED_PRODUCTS): void {
    this.inventory.clear();
    for (const product of seed) {
      this.inventory.set(product.sku, {
        sku: product.sku,
        name: product.name,
        available: product.available,
        reserved: 0,
      });
    }
  }
}

export const defaultInventoryRepository = new InventoryRepository();
