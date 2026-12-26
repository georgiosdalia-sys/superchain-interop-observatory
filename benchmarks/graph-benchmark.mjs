import { performance } from "node:perf_hooks";
import { DependencyGraph } from "../dist/src/graph/dependency-graph.js";
import { analyzeReorgImpact } from "../dist/src/graph/reorg-impact.js";

const ZERO_HASH = `0x${"0".repeat(64)}`;
const REPEATS = 3;

function hash(value) {
  return `0x${BigInt(value).toString(16).padStart(64, "0")}`;
}
function block(index) {
  return {
    chainId: index % 2 === 0 ? "10" : "20",
    blockNumber: BigInt(index),
    blockHash: hash(index + 1),
    parentHash: index < 2 ? ZERO_HASH : hash(index - 1),
    timestamp: index,
  };
}
function dependency(source, dependent, index) {
  return {
    source: {
      chainId: source.chainId,
      blockNumber: source.blockNumber,
      blockHash: source.blockHash,
    },
    dependent: {
      chainId: dependent.chainId,
      blockNumber: dependent.blockNumber,
      blockHash: dependent.blockHash,
    },
    messageIdentifier: {
      origin: `0x${"1".repeat(40)}`,
      chainId: source.chainId,
      blockNumber: source.blockNumber,
      logIndex: index,
      timestamp: index,
    },
    origin: "MESSAGE_RELAY",
    evidenceStatus: "CONFIRMED",
  };
}
function measure(operation) {
  const beforeHeap = process.memoryUsage().heapUsed;
  const start = performance.now();
  const result = operation();
  return {
    elapsedMs: Number((performance.now() - start).toFixed(3)),
    heapDeltaBytes: process.memoryUsage().heapUsed - beforeHeap,
    result,
  };
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
function summarize(samples) {
  return {
    medianElapsedMs: median(samples.map(sample => sample.elapsedMs)),
    sampleElapsedMs: samples.map(sample => sample.elapsedMs),
    medianHeapDeltaBytes: median(samples.map(sample => sample.heapDeltaBytes)),
    sampleHeapDeltaBytes: samples.map(sample => sample.heapDeltaBytes),
  };
}
function buildGraph(blocks) {
  const graph = new DependencyGraph();
  for (const item of blocks) graph.addBlock(item);
  for (let index = 1; index < blocks.length; index += 1) {
    graph.addDependency(dependency(blocks[index - 1], blocks[index], index));
  }
  return graph;
}
function runIteration(blocks) {
  const build = measure(() => {
    const graph = buildGraph(blocks);
    return { graph, stats: graph.getStats() };
  });
  const graph = build.result.graph;
  const traversal = measure(() => graph.getReachableBlocks(blocks[0]).length);
  const components = measure(() => graph.getStronglyConnectedComponents().length);
  const reorg = measure(() => analyzeReorgImpact(graph, [blocks[0]]));
  return {
    build: { elapsedMs: build.elapsedMs, heapDeltaBytes: build.heapDeltaBytes, stats: build.result.stats },
    dependencyTraversal: { elapsedMs: traversal.elapsedMs, heapDeltaBytes: traversal.heapDeltaBytes, reachableBlockCount: traversal.result },
    stronglyConnectedComponents: { elapsedMs: components.elapsedMs, heapDeltaBytes: components.heapDeltaBytes, componentCount: components.result },
    reorgImpact: {
      elapsedMs: reorg.elapsedMs,
      heapDeltaBytes: reorg.heapDeltaBytes,
      impactedBlockCount: reorg.result.impactedBlockCount,
      impactedDependencyCount: reorg.result.impactedDependencyCount,
      analysisStatus: reorg.result.analysisStatus,
    },
  };
}

const requestedSizes = process.argv.slice(2).map(Number);
const sizes = requestedSizes.length ? requestedSizes : [1000, 5000, 10000];
const results = [];
for (const size of sizes) {
  if (!Number.isSafeInteger(size) || size < 2 || size > 50000) {
    throw new Error(`Invalid graph size: ${size}. Use an integer from 2 to 50000.`);
  }
  const blocks = Array.from({ length: size }, (_, index) => block(index));
  runIteration(blocks); // warm-up, excluded from measured samples
  const samples = Array.from({ length: REPEATS }, () => runIteration(blocks));
  results.push({
    graphSize: size,
    dependencyCount: size - 1,
    repeats: REPEATS,
    warmupRuns: 1,
    build: {
      ...summarize(samples.map(sample => sample.build)),
      verticesAndEdgesPerSecond: Math.round(
        ((size + size - 1) / (median(samples.map(sample => sample.build.elapsedMs)) / 1000)),
      ),
    },
    dependencyTraversal: {
      ...summarize(samples.map(sample => sample.dependencyTraversal)),
      reachableBlockCount: samples[0].dependencyTraversal.reachableBlockCount,
    },
    stronglyConnectedComponents: {
      ...summarize(samples.map(sample => sample.stronglyConnectedComponents)),
      componentCount: samples[0].stronglyConnectedComponents.componentCount,
    },
    reorgImpact: {
      ...summarize(samples.map(sample => sample.reorgImpact)),
      impactedBlockCount: samples[0].reorgImpact.impactedBlockCount,
      impactedDependencyCount: samples[0].reorgImpact.impactedDependencyCount,
      analysisStatus: samples[0].reorgImpact.analysisStatus,
    },
  });
}

const maxRss = process.resourceUsage().maxRSS;
const maxRssBytes = process.platform === "darwin" ? maxRss : maxRss * 1024;
process.stdout.write(JSON.stringify({
  benchmark: "SIO synthetic dependency graph",
  node: process.version,
  platform: process.platform,
  architecture: process.arch,
  timestamp: new Date().toISOString(),
  methodology: {
    warmupRunsPerSize: 1,
    measuredRunsPerSize: REPEATS,
    aggregation: "median of three measured runs",
    memory: "process high-water maximum resident set size (RSS), sampled after all workloads; per-phase heap deltas are observational only",
    rssSource: "process.resourceUsage().maxRSS",
  },
  processPeakRssBytes: maxRssBytes,
  note: "Synthetic in-process measurements; not production RPC or OP Stack network performance.",
  results,
}, null, 2) + "\n");
