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

The JSON output records the Node.js version, platform, architecture, graph
sizes, dependency counts, elapsed time, and observed heap deltas for graph
construction, strongly connected component analysis, and reorg impact analysis.
It also records the impacted block/dependency counts and completeness status.

These are reproducible **synthetic, in-process measurements**, not production
RPC benchmarks or claims about OP Stack network performance. Heap deltas are
observational and can be affected by garbage collection and runtime state.
Compare runs only under documented, materially similar environments. No
wall-clock threshold is used as a CI pass/fail gate.

## Recorded CI smoke measurement

One successful GitHub Actions run (2026-12-26 13:02:57 UTC) recorded the
following single-pass measurements on Node.js v20.20.2, Linux x64:

| Blocks | Dependencies | Build (ms) | SCC (ms) | Reorg impact (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 | 999 | 18.208 | 7.300 | 13.754 |
| 5,000 | 4,999 | 58.008 | 24.070 | 51.513 |
| 10,000 | 9,999 | 77.438 | 42.152 | 118.485 |

For each size, all generated blocks were included in the reorg impact result,
and the analysis status was COMPLETE. The fixture reported zero missing parent
references. These values are a baseline from one shared CI runner, not stable
performance guarantees or statistically sampled benchmarks. Heap deltas are
especially sensitive to garbage collection; a negative observed delta occurred
during the 10,000-block reorg measurement and must not be interpreted as
negative allocation.
