# Performance

SPEC §14 targets (not claims):

- 50 concurrent clients, 100 calls/s for 60s on documented hardware
- Gateway-added P95 overhead under 25ms excluding upstream execution and connection setup
- Zero unexpected errors; no unbounded memory growth

## Generating a local report

```bash
# gateway + fixtures running, demo key exported:
export HARBOR_LOAD_KEY='…'
pnpm exec node scripts/load-report.mjs
```

Output: [`load-report.json`](./load-report.json).

The script records machine info, `/healthz` latency, and end-to-end `echo_echo_text` call
percentiles when a key is provided. It does **not** isolate pure gateway overhead; treat
numbers as local measurements, not marketing benchmarks.
