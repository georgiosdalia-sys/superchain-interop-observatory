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
