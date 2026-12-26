import { performance } from "node:perf_hooks";
import { runResilienceNetworkSimulation } from "../dist/src/simulation/network/resilience-network.js";

const sizes = process.argv.slice(2).map(Number);
const nodeCounts = sizes.length ? sizes : [100, 500, 1000];
const blockHash = "0x" + "a".repeat(64);

for (const count of nodeCounts) {
  if (!Number.isInteger(count) || count < 2 || count > 5000) {
    throw new Error("Network size must be an integer between 2 and 5000");
  }
  const nodes = Array.from({ length: count }, (_, index) => ({
    id: `node-${String(index).padStart(5, "0")}`,
    chainIds: ["10"],
  }));
  const links = Array.from({ length: count - 1 }, (_, index) => ({
    id: `link-${String(index).padStart(5, "0")}`,
    from: nodes[index].id,
    to: nodes[index + 1].id,
    latencyMs: 1,
  }));
  const scenario = {
    id: `benchmark-${count}`,
    description: `Linear observation network with ${count} nodes`,
    nodes,
    links,
    events: [{
      id: "publish",
      atMs: 0,
      type: "PUBLISH_OBSERVATION",
      nodeId: nodes[0].id,
      observation: { chainId: "10", blockNumber: 1n, blockHash },
    }],
  };

  const started = performance.now();
  const report = runResilienceNetworkSimulation(scenario);
  const elapsedMs = performance.now() - started;
  const receivedNodes = report.nodeStates.filter(node => node.observations.length > 0).length;
  process.stdout.write(JSON.stringify({
    nodeCount: count,
    linkCount: links.length,
    elapsedMs: Number(elapsedMs.toFixed(3)),
    receivedNodes,
    scheduledDeliveries: report.deliveryMetrics.scheduledDeliveries,
    successfulDeliveries: report.deliveryMetrics.successfulDeliveries,
    droppedDeliveries: report.deliveryMetrics.droppedDeliveries,
    converged: report.convergence[0]?.converged ?? false,
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
  }) + "\n");
}
