import { performance } from "node:perf_hooks";
import { DependencyGraph } from "../dist/src/graph/dependency-graph.js";
import { analyzeReorgImpact } from "../dist/src/graph/reorg-impact.js";

const ZERO_HASH = `0x${"0".repeat(64)}`;
function hash(value) {
  return `0x${BigInt(value).toString(16).padStart(64, "0")}`;
}
function block(index) {
  return {
    chainId: index % 2 === 0 ? "10" : "20",
    blockNumber: BigInt(index),
    blockHash: hash(index + 1),
    parentHash: index % 2 === 0 ? ZERO_HASH : hash(index),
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
function measure(name, operation) {
  const before = process.memoryUsage().heapUsed;
  const start = performance.now();
  const result = operation();
  const elapsedMs = performance.now() - start;
  const heapDeltaBytes = process.memoryUsage().heapUsed - before;
  return { name, elapsedMs: Number(elapsedMs.toFixed(3)), heapDeltaBytes, result };
}

const sizes = process.argv.slice(2).map(Number);
const selectedSizes = sizes.length ? sizes : [1000, 5000, 10000];
const results = [];
for (const size of selectedSizes) {
  if (!Number.isSafeInteger(size) || size < 2 || size > 50000) {
    throw new Error(`Invalid graph size: ${size}. Use an integer from 2 to 50000.`);
  }
  const graph = new DependencyGraph();
  const blocks = Array.from({ length: size }, (_, index) => block(index));
  const build = measure("build_graph", () => {
    for (const item of blocks) graph.addBlock(item);
    for (let index = 1; index < blocks.length; index += 1) {
      graph.addDependency(dependency(blocks[index - 1], blocks[index], index));
    }
    return graph.getStats();
  });
  const components = measure("strongly_connected_components", () =>
    graph.getStronglyConnectedComponents().length,
  );
  const reorg = measure("reorg_impact", () =>
    analyzeReorgImpact(graph, [blocks[0]]),
  );
  results.push({
    graphSize: size,
    dependencyCount: size - 1,
    build,
    components,
    reorg: {
      name: reorg.name,
      elapsedMs: reorg.elapsedMs,
      heapDeltaBytes: reorg.heapDeltaBytes,
      impactedBlockCount: reorg.result.impactedBlockCount,
      impactedDependencyCount: reorg.result.impactedDependencyCount,
      analysisStatus: reorg.result.analysisStatus,
    },
  });
}
process.stdout.write(JSON.stringify({
  benchmark: "SIO synthetic dependency graph",
  node: process.version,
  platform: process.platform,
  architecture: process.arch,
  timestamp: new Date().toISOString(),
  note: "Synthetic in-process measurements; heap deltas are observational, not isolated allocation measurements.",
  results,
}, null, 2) + "\n");
