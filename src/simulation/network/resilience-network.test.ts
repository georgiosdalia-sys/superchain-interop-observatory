import { describe, expect, it } from "vitest";

import { deserializeResilienceNetworkScenario, runResilienceNetworkSimulation, serializeResilienceNetworkScenario, type NetworkSimulationEvent, type ResilienceNetworkScenario, type SimulationNetworkLink, type SimulationNetworkNode } from "./resilience-network.js";

const hashA = "0x" + "1".repeat(64) as `0x${string}`;
const hashB = "0x" + "2".repeat(64) as `0x${string}`;

function baseScenario(): Omit<ResilienceNetworkScenario, "nodes" | "links" | "events"> & { nodes: SimulationNetworkNode[]; links: SimulationNetworkLink[]; events: NetworkSimulationEvent[] } {
  return {
    id: "network-basic",
    description: "Three nodes with a directed observation network",
    nodes: [
      { id: "alpha", chainIds: ["10"] },
      { id: "beta", chainIds: ["10"] },
      { id: "gamma", chainIds: ["10"] },
    ],
    links: [
      { id: "alpha-beta", from: "alpha", to: "beta", latencyMs: 10 },
      { id: "beta-gamma", from: "beta", to: "gamma", latencyMs: 20 },
      { id: "alpha-gamma", from: "alpha", to: "gamma", latencyMs: 50 },
    ],
    events: [{
      id: "publish-100",
      atMs: 0,
      type: "PUBLISH_OBSERVATION" as const,
      nodeId: "alpha",
      observation: { chainId: "10", blockNumber: 100n, blockHash: hashA },
    }],
  };
}

describe("resilience network simulation", () => {
  it("propagates observations with deterministic link latency", () => {
    const report = runResilienceNetworkSimulation(baseScenario());
    expect(report.deliveryMetrics.successfulDeliveries).toBe(2);
    expect(report.deliveryMetrics.duplicateDeliveriesPrevented).toBe(1);
    expect(report.convergence[0]?.converged).toBe(true);
    expect(report.nodeStates.find(node => node.nodeId === "gamma")
      ?.observations[0]?.receivedAtMs).toBe(30);
  });

  it("models a link partition and preserves node-local observation divergence", () => {
    const scenario = baseScenario();
    scenario.events.push({
      id: "partition-beta-gamma",
      atMs: 5,
      type: "SET_LINK_STATE",
      linkId: "beta-gamma",
      online: false,
    });
    const report = runResilienceNetworkSimulation(scenario);
    expect(report.deliveryMetrics.droppedDeliveries).toBe(0);
    expect(report.nodeStates.find(node => node.nodeId === "gamma")
      ?.observations[0]?.receivedAtMs).toBe(50);
    expect(report.convergence[0]?.converged).toBe(true);
  });

  it("models offline nodes and does not treat an unavailable node as converged", () => {
    const scenario = baseScenario();
    scenario.events.push({
      id: "gamma-offline",
      atMs: 5,
      type: "SET_NODE_STATE",
      nodeId: "gamma",
      online: false,
    });
    const report = runResilienceNetworkSimulation(scenario);
    expect(report.deliveryMetrics.droppedDeliveries).toBe(2);
    expect(report.convergence[0]?.onlineNodeCount).toBe(2);
    expect(report.nodeStates.find(node => node.nodeId === "gamma")?.online).toBe(false);
  });

  it("retains conflicting same-height hashes without choosing a canonical one", () => {
    const scenario = baseScenario();
    scenario.events.push({
      id: "publish-conflict",
      atMs: 100,
      type: "PUBLISH_OBSERVATION",
      nodeId: "gamma",
      observation: { chainId: "10", blockNumber: 100n, blockHash: hashB },
    });
    const report = runResilienceNetworkSimulation(scenario);
    expect(report.convergence[0]?.distinctHighestHashes).toEqual([hashA, hashB].sort());
    expect(report.convergence[0]?.converged).toBe(false);
  });

  it("replays identical scenarios deterministically", () => {
    const scenario = baseScenario();
    const first = runResilienceNetworkSimulation(scenario);
    const second = runResilienceNetworkSimulation(scenario);
    const serialize = (value: unknown) => JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? item.toString() : item,
    );
    expect(serialize(first)).toBe(serialize(second));
  });

  it("rejects malformed network topology and unknown event references", () => {
    const scenario = baseScenario();
    scenario.links.push({ id: "bad-link", from: "alpha", to: "missing", latencyMs: 1 });
    expect(() => runResilienceNetworkSimulation(scenario)).toThrow("unknown node");

    const invalid = baseScenario();
    invalid.events.push({
      id: "bad-event",
      atMs: 1,
      type: "SET_LINK_STATE",
      linkId: "missing",
      online: false,
    });
    expect(() => runResilienceNetworkSimulation(invalid)).toThrow("unknown link");
  });
});


  it("preserves conflicting hashes observed by the same node at the same height", () => {
    const report = runResilienceNetworkSimulation({
      id: "local-conflict",
      description: "One observer reports two hashes at the same height",
      nodes: [{ id: "observer", chainIds: ["10"] }],
      links: [],
      events: [
        {
          id: "hash-a",
          atMs: 0,
          type: "PUBLISH_OBSERVATION",
          nodeId: "observer",
          observation: { chainId: "10", blockNumber: 7n, blockHash: hashA },
        },
        {
          id: "hash-b",
          atMs: 1,
          type: "PUBLISH_OBSERVATION",
          nodeId: "observer",
          observation: { chainId: "10", blockNumber: 7n, blockHash: hashB },
        },
      ],
    });
    expect(report.convergence[0]?.distinctHighestHashes).toEqual([hashA, hashB].sort());
    expect(report.convergence[0]?.converged).toBe(false);
  });


  it("recovers propagation after a partition is restored and an observation is republished", () => {
    const scenario = baseScenario();
    scenario.events.push(
      {
        id: "partition",
        atMs: 5,
        type: "SET_LINK_STATE",
        linkId: "beta-gamma",
        online: false,
      },
      {
        id: "restore",
        atMs: 100,
        type: "SET_LINK_STATE",
        linkId: "beta-gamma",
        online: true,
      },
      {
        id: "republish",
        atMs: 110,
        type: "PUBLISH_OBSERVATION",
        nodeId: "alpha",
        observation: { chainId: "10", blockNumber: 101n, blockHash: hashB },
      },
    );
    const report = runResilienceNetworkSimulation(scenario);
    expect(report.convergence[0]?.highestObservedBlockNumber).toBe("101");
    expect(report.convergence[0]?.converged).toBe(true);
    expect(report.nodeStates.every(node =>
      node.observations.some(item => item.blockNumber === "101"),
    )).toBe(true);
  });

  it("round-trips deterministic replay fixtures with bigint block numbers", () => {
    const scenario = baseScenario();
    const exported = serializeResilienceNetworkScenario(scenario);
    const imported = deserializeResilienceNetworkScenario(exported);
    expect(imported.events[0]?.type).toBe("PUBLISH_OBSERVATION");
    if (imported.events[0]?.type === "PUBLISH_OBSERVATION") {
      expect(imported.events[0].observation.blockNumber).toBe(100n);
    }
    const originalReport = runResilienceNetworkSimulation(scenario);
    const replayReport = runResilienceNetworkSimulation(imported);
    const serialize = (value: unknown) => JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? item.toString() : item,
    );
    expect(serialize(replayReport)).toBe(serialize(originalReport));
  });

  it("rejects malformed replay fixtures", () => {
    expect(() => deserializeResilienceNetworkScenario("not-json")).toThrow("valid JSON");
    expect(() => deserializeResilienceNetworkScenario("{}")).toThrow("required fields");
    expect(() => deserializeResilienceNetworkScenario(JSON.stringify({
      id: "bad",
      description: "bad",
      nodes: [{ id: "n", chainIds: ["10"] }],
      links: [],
      events: [{
        id: "event",
        atMs: 0,
        type: "PUBLISH_OBSERVATION",
        nodeId: "n",
        observation: { chainId: "10", blockNumber: "not-a-number", blockHash: hashA },
      }],
    }))).toThrow("Invalid observation fixture fields");
  });


describe("resilience network replay and chain-specific convergence", () => {
  it("counts only online nodes subscribed to the chain when assessing convergence", () => {
    const report = runResilienceNetworkSimulation({
      id: "chain-subscriptions",
      description: "Different nodes subscribe to different chains",
      nodes: [
        { id: "alpha", chainIds: ["10"] },
        { id: "beta", chainIds: ["10"] },
        { id: "gamma", chainIds: ["20"] },
      ],
      links: [{ id: "alpha-beta", from: "alpha", to: "beta", latencyMs: 5 }],
      events: [{
        id: "publish-10",
        atMs: 0,
        type: "PUBLISH_OBSERVATION",
        nodeId: "alpha",
        observation: { chainId: "10", blockNumber: 1n, blockHash: hashA },
      }],
    });
    const chain10 = report.convergence.find(item => item.chainId === "10");
    const chain20 = report.convergence.find(item => item.chainId === "20");
    expect(chain10?.onlineNodeCount).toBe(2);
    expect(chain10?.converged).toBe(true);
    expect(chain20?.onlineNodeCount).toBe(1);
    expect(chain20?.converged).toBe(false);
  });

  it("models observation recovery after a network partition is restored", () => {
    const report = runResilienceNetworkSimulation({
      id: "partition-recovery",
      description: "A later observation propagates after a link is restored",
      nodes: [
        { id: "alpha", chainIds: ["10"] },
        { id: "beta", chainIds: ["10"] },
        { id: "gamma", chainIds: ["10"] },
      ],
      links: [
        { id: "alpha-beta", from: "alpha", to: "beta", latencyMs: 10 },
        { id: "beta-gamma", from: "beta", to: "gamma", latencyMs: 20 },
      ],
      events: [
        {
          id: "publish-before-partition",
          atMs: 0,
          type: "PUBLISH_OBSERVATION",
          nodeId: "alpha",
          observation: { chainId: "10", blockNumber: 100n, blockHash: hashA },
        },
        {
          id: "partition",
          atMs: 5,
          type: "SET_LINK_STATE",
          linkId: "beta-gamma",
          online: false,
        },
        {
          id: "restore",
          atMs: 30,
          type: "SET_LINK_STATE",
          linkId: "beta-gamma",
          online: true,
        },
        {
          id: "publish-after-recovery",
          atMs: 31,
          type: "PUBLISH_OBSERVATION",
          nodeId: "alpha",
          observation: { chainId: "10", blockNumber: 101n, blockHash: hashB },
        },
      ],
    });
    const gamma = report.nodeStates.find(node => node.nodeId === "gamma");
    expect(gamma?.observations).toHaveLength(1);
    expect(gamma?.observations[0]).toMatchObject({
      blockNumber: "101",
      blockHash: hashB,
      receivedAtMs: 61,
    });
  });

  it("exports and imports a stable versioned scenario archive", () => {
    const scenario = baseScenario();
    const exported = serializeResilienceNetworkScenario(scenario);
    const restored = deserializeResilienceNetworkScenario(exported);
    expect(restored.events[0]).toMatchObject({
      type: "PUBLISH_OBSERVATION",
      observation: { blockNumber: 100n },
    });
    expect(runResilienceNetworkSimulation(restored))
      .toEqual(runResilienceNetworkSimulation(scenario));

    const reordered: ResilienceNetworkScenario = {
      ...scenario,
      nodes: [...scenario.nodes].reverse(),
      links: [...scenario.links].reverse(),
      events: [...scenario.events].reverse(),
    };
    expect(serializeResilienceNetworkScenario(reordered)).toBe(exported);
  });

  it("rejects malformed or unsupported scenario archives", () => {
    expect(() => deserializeResilienceNetworkScenario("not-json"))
      .toThrow("valid JSON");
    expect(() => deserializeResilienceNetworkScenario(JSON.stringify({
      schemaVersion: "9.0.0",
      scenario: {},
    }))).toThrow("Unsupported");
    const malformed = {
      schemaVersion: "1.0.0",
      scenario: {
        ...baseScenario(),
        events: [{
          id: "bad-block",
          atMs: 0,
          type: "PUBLISH_OBSERVATION",
          nodeId: "alpha",
          observation: { chainId: "10", blockNumber: "-1", blockHash: hashA },
        }],
      },
    };
    expect(() => deserializeResilienceNetworkScenario(JSON.stringify(malformed)))
      .toThrow("non-negative decimal");
  });

  it("rejects duplicate chain subscriptions on one node", () => {
    expect(() => runResilienceNetworkSimulation({
      id: "duplicate-chain",
      description: "Invalid duplicate chain subscription",
      nodes: [{ id: "alpha", chainIds: ["10", "10"] }],
      links: [],
      events: [],
    })).toThrow("Chain IDs per node must be unique");
  });
});
