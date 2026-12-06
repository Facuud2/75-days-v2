#!/usr/bin/env node

/**
 * Lightweight, zero-dependency concurrency load smoke test for 75-days-v2.
 * Simulates 50–100+ concurrent virtual users (VUs) against a local production build or staging URL.
 */

function parseArgs(argv) {
  const args = {
    url: process.env.LOAD_TEST_URL || 'http://127.0.0.1:3000',
    vus: 100,
    requests: 300,
    maxP95: 1000,
    timeout: 10000,
    endpoint: null,
    deep: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg === '--deep') {
      args.deep = true;
    } else if (arg.startsWith('--url=')) {
      args.url = arg.slice('--url='.length);
    } else if (arg === '--url' && argv[i + 1]) {
      args.url = argv[++i];
    } else if (arg.startsWith('--vus=')) {
      args.vus = Number(arg.slice('--vus='.length));
    } else if (arg === '--vus' && argv[i + 1]) {
      args.vus = Number(argv[++i]);
    } else if (arg.startsWith('--requests=')) {
      args.requests = Number(arg.slice('--requests='.length));
    } else if (arg === '--requests' && argv[i + 1]) {
      args.requests = Number(argv[++i]);
    } else if (arg.startsWith('--max-p95=')) {
      args.maxP95 = Number(arg.slice('--max-p95='.length));
    } else if (arg === '--max-p95' && argv[i + 1]) {
      args.maxP95 = Number(argv[++i]);
    } else if (arg.startsWith('--timeout=')) {
      args.timeout = Number(arg.slice('--timeout='.length));
    } else if (arg === '--timeout' && argv[i + 1]) {
      args.timeout = Number(argv[++i]);
    } else if (arg.startsWith('--endpoint=')) {
      args.endpoint = arg.slice('--endpoint='.length);
    } else if (arg === '--endpoint' && argv[i + 1]) {
      args.endpoint = argv[++i];
    }
  }
  return args;
}

function printHelp() {
  console.log(`Usage: node scripts/load-test.mjs [options]

Options:
  --url <baseUrl>       Target base URL (default: http://127.0.0.1:3000)
  --vus <number>        Concurrent virtual users (default: 100)
  --requests <number>   Total requests per scenario (default: 300)
  --max-p95 <ms>        Max allowed p95 latency in ms (default: 1000)
  --timeout <ms>        Per-request timeout in ms (default: 10000)
  --endpoint <path>     Single custom endpoint path to test (e.g. /api/health)
  --deep                Include /api/health?deep=1 DB readiness check
  --help, -h            Show this help message`);
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function runScenario(baseUrl, path, { vus, requests, timeout, maxP95 }) {
  const targetUrl = new URL(path, baseUrl).toString();
  const latencies = [];
  const statusCounts = {};
  let networkErrors = 0;
  let status5xx = 0;
  let nextIndex = 0;

  const startedAt = performance.now();

  async function worker() {
    while (true) {
      const current = nextIndex++;
      if (current >= requests) return;

      const reqStart = performance.now();
      try {
        const res = await fetch(targetUrl, {
          method: 'GET',
          signal: AbortSignal.timeout(timeout),
        });
        await res.arrayBuffer();
        const elapsed = performance.now() - reqStart;
        latencies.push(elapsed);
        statusCounts[res.status] = (statusCounts[res.status] || 0) + 1;
        if (res.status >= 500) {
          status5xx++;
        }
      } catch {
        const elapsed = performance.now() - reqStart;
        latencies.push(elapsed);
        networkErrors++;
      }
    }
  }

  const workerCount = Math.min(vus, requests);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const totalSec = Math.max((performance.now() - startedAt) / 1000, 0.001);
  const sorted = [...latencies].sort((a, b) => a - b);
  const p50 = percentile(sorted, 50);
  const p95 = percentile(sorted, 95);
  const p99 = percentile(sorted, 99);
  const rps = requests / totalSec;

  console.log(`\n[Load Smoke] ${path} (VUs=${vus}, Requests=${requests})`);
  console.log(
    `  RPS: ${rps.toFixed(1)} | p50: ${p50.toFixed(1)}ms | p95: ${p95.toFixed(1)}ms | p99: ${p99.toFixed(1)}ms`
  );
  console.log(
    `  Statuses: ${JSON.stringify(statusCounts)} | 5xx: ${status5xx} | Network errors: ${networkErrors}`
  );

  const passed = status5xx === 0 && networkErrors === 0 && p95 <= maxP95;
  if (!passed) {
    console.error(
      `  FAIL: 5xx=${status5xx} (expected 0), networkErrors=${networkErrors} (expected 0), p95=${p95.toFixed(1)}ms (budget <= ${maxP95}ms)`
    );
  }
  return passed;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    process.exit(0);
  }

  const endpoints = args.endpoint
    ? [args.endpoint]
    : ['/api/health', '/api/auth/me', ...(args.deep ? ['/api/health?deep=1'] : [])];

  let allPassed = true;
  for (const endpoint of endpoints) {
    const ok = await runScenario(args.url, endpoint, args);
    if (!ok) allPassed = false;
  }

  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error('[load-test] Fatal error:', err);
  process.exit(1);
});
