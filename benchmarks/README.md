# Graph benchmark

Run from the repository root:

```sh
npm run benchmark:graph
```

The default run measures synthetic dependency graphs with 1,000, 5,000, and
10,000 blocks. To select sizes, run the script after building:

```sh
npm run build
node benchmarks/graph-benchmark.mjs 2000 8000
```

## Workload and methodology

Each dataset contains two interleaved chain IDs, a deterministic parent
relationship within each chain, and a confirmed dependency edge between each
adjacent generated block. The benchmark measures graph construction,
indexed dependency traversal from the first block, strongly connected
components, and reorganization impact.

For each graph size the runner performs one warm-up iteration, excluded from
the results, followed by three measured iterations. It reports the median
elapsed time and all three samples for each phase. Graph construction
throughput is reported as vertices plus edges processed per second. The output
records Node.js version, platform, architecture, dataset size, dependency
count, and result counts.

Memory reporting has two deliberately separate meanings:

- `processPeakRssBytes` is the process high-water resident set size reported
  by `process.resourceUsage().maxRSS`. On Linux the source value is in KiB
  and is converted to bytes. It is process-wide across the benchmark run,
  not an isolated per-phase peak.
- Per-phase `heapDeltaBytes` is the observed difference between heap usage
  immediately before and after that synchronous phase. It is not peak heap
  consumption or isolated allocation and is sensitive to garbage collection.

These are reproducible **synthetic, in-process measurements**, not production
RPC benchmarks or claims about OP Stack network performance. No wall-clock
threshold is used as a CI pass/fail gate. Compare results only under documented,
materially similar environments.

## Controlled integration test

`src/evidence/rpc-client.integration.test.ts` starts two local HTTP JSON-RPC
servers bound to loopback on ephemeral ports. The servers return deliberately
different block hashes for the same requested height. The test exercises the
real HTTP request/response path of `ReadOnlyRpcClient`, preserves endpoint
provenance and timestamps, and confirms that conflicting observations remain
distinct. It requires no public RPC endpoint, credentials, or network access.
This is a controlled client integration test, not a live multi-node OP Stack
network test or a protocol-validity assertion.

## Recorded CI measurements

GitHub Actions run
[51952557622](https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51952557622)
completed successfully on 2026-12-26 13:12:06 UTC, Node.js v20.20.2,
Linux x64. Each graph size used one warm-up plus three measured runs; timings
below are medians. Process peak RSS for the complete benchmark process was
201,019,392 bytes.

| Blocks | Dependencies | Build median (ms) | Build throughput (vertices + edges/s) | Traversal median (ms) | SCC median (ms) | Reorg median (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 999 | 10.896 | 183,462 | 3.983 | 4.068 | 10.897 |
| 5,000 | 4,999 | 39.504 | 253,114 | 11.914 | 19.097 | 43.650 |
| 10,000 | 9,999 | 82.552 | 242,259 | 26.032 | 41.293 | 89.918 |

All runs returned the expected reachable, component, and impacted block counts;
reorganization analysis status was COMPLETE for all three sizes. These shared
runner observations are baselines, not production performance guarantees.
Per-phase heap deltas can be negative or vary materially due to garbage
collection and must not be interpreted as allocation or peak memory.
