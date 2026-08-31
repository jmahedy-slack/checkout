# We Are Wild Checkout Service

A lightweight Node.js checkout and inventory reservation service for We Are Wild ecommerce flows.

## Purpose

Simulates a Shopify-style checkout pipeline:

1. Validate request
2. Check inventory
3. Acquire SKU reservation lock
4. Re-check availability and reserve inventory
5. Create order
6. Return confirmation

The service is designed for internal demos of checkout, inventory reservation, and operational observability.

## Architecture

```mermaid
flowchart LR
  client[ShopifyClient] --> checkoutApi[CheckoutAPI]
  checkoutApi --> inventoryService[InventoryService]
  checkoutApi --> orderService[OrderService]
  inventoryService --> inventoryRepo[InventoryRepository]
  inventoryService --> skuLock[SkuLockManager]
  orderService --> orderRepo[OrderRepository]
```

## Installation

```bash
npm install
```

## Running locally

```bash
npm run dev
```

The service listens on port `3000` by default.

Environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `INVENTORY_VALIDATION_TIMEOUT_MS` | `5000` | Reservation lock wait timeout |
| `RESERVATION_PERSISTENCE_MS` | `200` | Simulated reservation write latency |

## API endpoints

### `GET /health`

Returns service health. Liveness stays `healthy` even when a SKU reservation queue is deep; `max_reservation_queue` is included for checkout saturation alerting.

```json
{
  "status": "healthy",
  "service": "order-service",
  "max_reservation_queue": 0
}
```

### `GET /inventory`

Returns current demo inventory snapshot.

### `POST /checkout`

Example request:

```json
{
  "customerId": "demo-customer-001",
  "items": [
    {
      "sku": "NW-DEO-REFILL-50",
      "quantity": 1
    }
  ]
}
```

Example response:

```json
{
  "status": "confirmed",
  "orderId": "WW-50001"
}
```

## Demo products

| SKU | Product | Starting inventory |
| --- | --- | --- |
| NW-DEO-REFILL-50 | Refillable Deodorant | 124 |
| NW-DEO-NAT-50 | Natural Deodorant | 86 |
| NW-BODY-WASH-250 | Natural Body Wash | 64 |
| NW-SHAMPOO-75 | Shampoo Bar | 52 |
| NW-BUNDLE-CARE | Body Care Bundle | 38 |

`NW-DEO-REFILL-50` is seeded with the highest starting inventory to reflect campaign demand.

## Testing

```bash
npm test
```

The suite covers successful checkout, insufficient inventory, invalid SKUs, invalid requests, order creation, moderate concurrency, and SKU reservation locking behaviour.

## Load testing

Start the service locally, then run:

```bash
npm run load-test -- --concurrency=5
npm run load-test -- --concurrency=30
```

Optional flags:

- `--requests=30`
- `--sku=NW-DEO-REFILL-50`
- `--base-url=http://localhost:3000`

The utility reports request count, successful/failed checkouts, average latency, and p95 latency.

## Logging

Structured logs include:

- timestamp
- level
- request ID
- route
- SKU
- inventory validation duration
- reservation duration
- lock wait time
- checkout result
- errors

Example:

```text
INFO checkout_started request_id=ord_123 sku=NW-DEO-REFILL-50
INFO inventory_available request_id=ord_123 quantity=124
INFO reservation_created request_id=ord_123 sku=NW-DEO-REFILL-50
INFO order_created request_id=ord_123 order_id=WW-50001
INFO checkout_completed request_id=ord_123 duration_ms=184
```

## Inventory validation v3

Recent releases use **inventory-validation-v3**, a SKU-level reservation locking mechanism intended to prevent overselling during high-volume campaigns. The lock covers only the in-memory availability check and decrement. Reservation persistence runs after the lock is released so campaign traffic for a hot SKU is not serialised behind write latency. Timed-out waiters unlink from the lock queue so a single timeout cannot poison later checkouts.
