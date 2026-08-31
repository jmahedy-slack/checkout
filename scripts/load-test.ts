#!/usr/bin/env node
/**
 * Developer load-test utility for checkout throughput analysis.
 *
 * Usage:
 *   npm run load-test -- --concurrency=5
 *   npm run load-test -- --concurrency=30
 */

const DEFAULT_BASE_URL = process.env.CHECKOUT_BASE_URL ?? 'http://localhost:3000';
const DEFAULT_SKU = 'NW-DEO-REFILL-50';
const DEFAULT_REQUESTS = 30;

interface LoadTestOptions {
  baseUrl: string;
  sku: string;
  concurrency: number;
  requests: number;
}

interface LoadTestResult {
  latencyMs: number;
  success: boolean;
  status: number;
}

function parseArgs(argv: string[]): LoadTestOptions {
  const options: LoadTestOptions = {
    baseUrl: DEFAULT_BASE_URL,
    sku: DEFAULT_SKU,
    concurrency: 5,
    requests: DEFAULT_REQUESTS,
  };

  for (const arg of argv) {
    if (arg.startsWith('--concurrency=')) {
      options.concurrency = Number(arg.split('=')[1]);
    } else if (arg.startsWith('--requests=')) {
      options.requests = Number(arg.split('=')[1]);
    } else if (arg.startsWith('--sku=')) {
      options.sku = arg.split('=')[1];
    } else if (arg.startsWith('--base-url=')) {
      options.baseUrl = arg.split('=')[1];
    }
  }

  return options;
}

function percentile(values: number[], pct: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((pct / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

async function sendCheckout(baseUrl: string, sku: string, index: number): Promise<LoadTestResult> {
  const started = Date.now();
  const response = await fetch(`${baseUrl}/checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-request-id': `load_${index}`,
    },
    body: JSON.stringify({
      customerId: `load-customer-${index}`,
      items: [{ sku, quantity: 1 }],
    }),
  });

  return {
    latencyMs: Date.now() - started,
    success: response.status === 201,
    status: response.status,
  };
}

async function runLoadTest(options: LoadTestOptions): Promise<void> {
  const results: LoadTestResult[] = [];
  let cursor = 0;

  async function worker(workerId: number): Promise<void> {
    while (cursor < options.requests) {
      const index = cursor;
      cursor += 1;
      try {
        results.push(await sendCheckout(options.baseUrl, options.sku, index + workerId * 1000));
      } catch {
        results.push({ latencyMs: 0, success: false, status: 0 });
      }
    }
  }

  const workers = Array.from({ length: options.concurrency }, (_, workerId) => worker(workerId));
  await Promise.all(workers);

  const latencies = results.filter((result) => result.latencyMs > 0).map((result) => result.latencyMs);
  const successful = results.filter((result) => result.success).length;
  const failed = results.length - successful;
  const averageLatency =
    latencies.length === 0 ? 0 : latencies.reduce((sum, value) => sum + value, 0) / latencies.length;

  console.log('We Are Wild checkout load test');
  console.log(`base_url=${options.baseUrl}`);
  console.log(`sku=${options.sku}`);
  console.log(`requests=${options.requests}`);
  console.log(`concurrency=${options.concurrency}`);
  console.log(`successful_checkouts=${successful}`);
  console.log(`failed_checkouts=${failed}`);
  console.log(`average_latency_ms=${averageLatency.toFixed(1)}`);
  console.log(`p95_latency_ms=${percentile(latencies, 95).toFixed(1)}`);

  const statusCounts = results.reduce<Record<number, number>>((acc, result) => {
    acc[result.status] = (acc[result.status] ?? 0) + 1;
    return acc;
  }, {});

  console.log('status_counts=', JSON.stringify(statusCounts));
}

const options = parseArgs(process.argv.slice(2));
runLoadTest(options).catch((error) => {
  console.error('Load test failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
