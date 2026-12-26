import { describe, expect, it } from "vitest";

import type { BlockNode, BlockRef, DependencyEdge } from "../domain/types.js";
import { DependencyGraph } from "../graph/dependency-graph.js";
import { runResilienceSimulation } from "./resilience-simulation.js";

function hash(value: number): `0x${string}` {
  return `0x${value.toString(16).padStart(64, "0")}`;
}
function block(chainId: string, number: bigint, value: number): BlockNode {
  return {
    chainId,
    blockNumber: number,
    blockHash: hash(value),
    parentHash: hash(0),
    timestamp: Number(number),
  };
}
function edge(source: BlockRef, dependent: BlockRef, logIndex: number): DependencyEdge {
  return {
    source,
    dependent,
    messageIdentifier: {
      origin: "0x1111111111111111111111111111111111111111",
      blockNumber: source.blockNumber,
      logIndex,
      timestamp: Number(source.blockNumber),
      chainId: source.chainId,
    },
    origin: "MESSAGE_RELAY",
    evidenceStatus: "CONFIRMED",
  };
}
function fixture() {
  const graph = new DependencyGraph();
  const source = block("10", 100n, 1);
  const dependent = block("20", 200n, 2);
  const downstream = block("30", 300n, 3);
  graph.addBlock(source);
  graph.addBlock(dependent);
  graph.addBlock(downstream);
  graph.addDependency(edge(source, dependent, 0));
  graph.addDependency(edge(dependent, downstream, 1));
  return { graph, source, dependent, downstream };
}

describe("resilience simulation", () => {
  it("simulates a baseline confirmed dependency impact", () => {
    const { graph, source } = fixture();
    const report = runResilienceSimulation([{
      id: "baseline",
      description: "No evidence faults",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
    }]);

    expect(report.simulationCount).toBe(1);
    expect(report.results[0]?.projection.status).toBe("CONDITIONAL_IMPACT");
    expect(report.results[0]?.preflight.impactedBlocks).toHaveLength(3);
    expect(report.results[0]?.appliedFaults).toEqual([]);
  });

  it("simulates missing block evidence as unresolved without mutating the source graph", () => {
    const { graph, source, dependent } = fixture();
    const snapshot = graph.snapshot();
    const report = runResilienceSimulation([{
      id: "missing-block",
      description: "Dependent block evidence disappears",
      graph: snapshot,
      hypotheticalReorgedBlocks: [source],
      faults: [{ type: "REMOVE_BLOCK_EVIDENCE", block: dependent }],
    }]);

    expect(report.results[0]?.projection.status).toBe("UNRESOLVED");
    expect(report.results[0]?.preflight.evidenceCompleteness).toBe("INCOMPLETE");
    expect(graph.getBlocks()).toHaveLength(3);
    expect(graph.getDependencies()).toHaveLength(2);
  });

  it("simulates uncertain dependency evidence without propagating it as confirmed", () => {
    const { graph, source, dependent } = fixture();
    const report = runResilienceSimulation([{
      id: "unknown-edge",
      description: "Dependency evidence becomes unknown",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
      faults: [{
        type: "ALTER_DEPENDENCY_EVIDENCE",
        source,
        dependent,
        messageLogIndex: 0,
        evidenceStatus: "UNKNOWN",
      }],
    }]);

    expect(report.results[0]?.projection.status).toBe("UNRESOLVED");
    expect(report.results[0]?.preflight.impactedBlocks).toHaveLength(1);
    expect(report.results[0]?.preflight.uncertainDependencies).toHaveLength(1);
  });

  it("returns deterministic results and scenario comparison independent of input order", () => {
    const { graph, source, dependent } = fixture();
    const baseline = {
      id: "baseline",
      description: "Baseline",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
    };
    const faulted = {
      id: "faulted",
      description: "Missing dependent block",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
      faults: [{ type: "REMOVE_BLOCK_EVIDENCE" as const, block: dependent }],
    };
    const first = runResilienceSimulation([baseline, faulted]);
    const second = runResilienceSimulation([faulted, baseline]);

    const serialize = (value: unknown) => JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? item.toString() : item,
    );
    expect(serialize(first)).toBe(serialize(second));
    expect(first.comparison.comparisons.map(item => item.scenarioId)).toEqual([
      "baseline",
      "faulted",
    ]);
  });

  it("rejects invalid scenario sets and fault targets", () => {
    const { graph, source, dependent } = fixture();
    expect(() => runResilienceSimulation([])).toThrow("At least one");
    expect(() => runResilienceSimulation([
      {
        id: "same",
        description: "First",
        graph: graph.snapshot(),
        hypotheticalReorgedBlocks: [source],
      },
      {
        id: "same",
        description: "Second",
        graph: graph.snapshot(),
        hypotheticalReorgedBlocks: [source],
      },
    ])).toThrow("unique");
    expect(() => runResilienceSimulation([{
      id: "bad-fault",
      description: "Unknown target",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
      faults: [{
        type: "ALTER_DEPENDENCY_EVIDENCE",
        source,
        dependent,
        messageLogIndex: 999,
        evidenceStatus: "UNKNOWN",
      }],
    }])).toThrow("not present");
  });

  it("keeps conflicting dependency evidence unresolved", () => {
    const { graph, source, dependent } = fixture();
    const report = runResilienceSimulation([{
      id: "conflicting-edge",
      description: "Endpoint observations conflict for a dependency",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
      faults: [{
        type: "ALTER_DEPENDENCY_EVIDENCE",
        source,
        dependent,
        messageLogIndex: 0,
        evidenceStatus: "CONFLICTING",
      }],
    }]);

    expect(report.results[0]?.projection.status).toBe("UNRESOLVED");
    expect(report.results[0]?.preflight.uncertainDependencies[0]?.evidenceStatus).toBe("CONFLICTING");
    expect(report.results[0]?.preflight.impactedBlocks).toHaveLength(1);
  });

  it("propagates a hypothetical parent-chain reorganization through confirmed cross-chain dependencies", () => {
    const graph = new DependencyGraph();
    const root = block("10", 100n, 10);
    const child = { ...block("10", 101n, 11), parentHash: hash(10) };
    const dependent = block("20", 200n, 20);
    graph.addBlock(root);
    graph.addBlock(child);
    graph.addBlock(dependent);
    graph.addDependency(edge(child, dependent, 0));

    const report = runResilienceSimulation([{
      id: "parent-chain-reorg",
      description: "Hypothetical source ancestor reorganization",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [root],
    }]);

    expect(report.results[0]?.projection.status).toBe("CONDITIONAL_IMPACT");
    expect(report.results[0]?.preflight.impactedBlocks).toHaveLength(3);
    expect(report.results[0]?.preflight.confirmedDependencies).toHaveLength(1);
  });

  it("handles combined observation loss and dependency uncertainty conservatively", () => {
    const { graph, source, dependent, downstream } = fixture();
    const report = runResilienceSimulation([{
      id: "combined-faults",
      description: "Missing downstream observation plus uncertain dependency evidence",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
      faults: [
        { type: "REMOVE_BLOCK_EVIDENCE", block: downstream },
        {
          type: "ALTER_DEPENDENCY_EVIDENCE",
          source,
          dependent,
          messageLogIndex: 0,
          evidenceStatus: "UNKNOWN",
        },
      ],
    }]);

    expect(report.results[0]?.projection.status).toBe("UNRESOLVED");
    expect(report.results[0]?.preflight.evidenceCompleteness).toBe("INCOMPLETE");
    expect(report.results[0]?.preflight.uncertaintyReasons.length).toBeGreaterThan(0);
  });

});


  it("simulates a parent reorganization across descendants and a cross-chain dependency", () => {
    const graph = new DependencyGraph();
    const parent = block("10", 100n, 1);
    const child = {
      ...block("10", 101n, 2),
      parentHash: hash(1),
    };
    const remote = block("20", 200n, 3);
    graph.addBlock(parent);
    graph.addBlock(child);
    graph.addBlock(remote);
    graph.addDependency(edge(child, remote, 0));

    const report = runResilienceSimulation([{
      id: "parent-reorg",
      description: "Parent block reorganization",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [parent],
    }]);

    expect(report.results[0]?.projection.status).toBe("CONDITIONAL_IMPACT");
    expect(report.results[0]?.preflight.impactedBlocks).toHaveLength(3);
  });

  it("combines block evidence loss and conflicting dependency evidence conservatively", () => {
    const { graph, source, dependent } = fixture();
    const report = runResilienceSimulation([{
      id: "combined-fault",
      description: "Missing dependent block and conflicting dependency evidence",
      graph: graph.snapshot(),
      hypotheticalReorgedBlocks: [source],
      faults: [
        { type: "REMOVE_BLOCK_EVIDENCE", block: dependent },
        {
          type: "ALTER_DEPENDENCY_EVIDENCE",
          source,
          dependent,
          messageLogIndex: 0,
          evidenceStatus: "CONFLICTING",
        },
      ],
    }]);

    expect(report.results[0]?.projection.status).toBe("UNRESOLVED");
    expect(report.results[0]?.preflight.uncertainDependencies).toHaveLength(1);
    expect(report.results[0]?.preflight.uncertaintyReasons).toContain(
      "MISSING_DEPENDENCY_BLOCK",
    );
  });
