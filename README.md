# We Are Wild Checkout Service

A lightweight Node.js checkout and inventory reservation service for We Are Wild ecommerce flows.

## Purpose

Simulates a Shopify-style checkout pipeline:

1. Validate request
2. Check inventory
3. Reserve inventory
4. Create order
5. Return confirmation

## Architecture

```mermaid
flowchart LR
  client[ShopifyClient] --> checkoutApi[CheckoutAPI]
  checkoutApi --> inventoryService[InventoryService]
  checkoutApi --> orderService[OrderService]
  inventoryService --> inventoryRepo[InventoryRepository]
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

## API endpoints

### `GET /health`

Returns service health.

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

## Testing

```bash
npm test
```

## Logging

Structured logs include request ID, route, SKU, validation/reservation timings, and checkout result.
