export interface ProductInventory {
  sku: string;
  name: string;
  available: number;
  reserved: number;
}

export interface InventoryCheckResult {
  sku: string;
  available: number;
  requested: number;
  sufficient: boolean;
}

export interface ReservationResult {
  sku: string;
  quantity: number;
  reservationId: string;
}

export interface InventorySnapshot {
  sku: string;
  name: string;
  available: number;
  reserved: number;
}
