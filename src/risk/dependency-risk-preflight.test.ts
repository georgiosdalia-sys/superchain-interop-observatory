import { describe, expect, it } from "vitest";

import type { BlockNode, BlockRef, DependencyEdge } from "../domain/types.js";
import { DependencyGraph } from "../graph/dependency-graph.js";
import { analyzeDependencyRiskPreflight } from "./dependency-risk-preflight.js";

function hash(value: number): `0x${string}` {
  return `0x${value.toString(16).padStart(64, "0")}`;
}
function block(
  chainId: string,
  blockNumber: bigint,
  hashValue: number,
  parentHashValue = 0,
): BlockNode {
  return {
    chainId,
    blockNumber,
    blockHash: hash(hashValue),
    parentHash: hash(parentHashValue),
    timestamp: Number(blockNumber),
  };
}
function dependency(
  source: BlockRef,
  dependent: BlockRef,
  logIndex: number,
  evidenceStatus: DependencyEdge["evidenceStatus"] = "CONFIRMED",
): DependencyEdge {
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
    evidenceStatus,
  };
}
function scenario(...blocks: BlockRef[]) {
  return {
    id: "scenario-001",
    description: "Hypothetical source-chain reorganization",
    hypotheticalReorgedBlocks: blocks,
  };
}

describe("dependency risk preflight", () => {
  it("identifies confirmed direct and multi-hop cross-chain exposure", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    const dependent = block("20", 200n, 2);
    const downstream = block("30", 300n, 3);
    for (const item of [source, dependent, downstream]) graph.addBlock(item);
    graph.addDependency(dependency(source, dependent, 0));
    graph.addDependency(dependency(dependent, downstream, 1));

    const report = analyzeDependencyRiskPreflight(graph, scenario(source));
    expect(report.assessment).toBe("EXPOSURE_IDENTIFIED");
    expect(report.evidenceCompleteness).toBe("COMPLETE");
    expect(report.impactedBlocks).toHaveLength(3);
    expect(report.confirmedDependencies).toHaveLength(2);
    expect(report.findings.map(item => item.type)).toEqual([
      "CONFIRMED_DEPENDENCY_EXPOSURE",
      "CONFIRMED_DEPENDENCY_EXPOSURE",
    ]);
    expect(report.limitations[0]).toContain("not a SAFE");
  });

  it("does not propagate through uncertain edges and reports incomplete exposure", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    const dependent = block("20", 200n, 2);
    graph.addBlock(source);
    graph.addBlock(dependent);
    graph.addDependency(dependency(source, dependent, 0, "UNKNOWN"));

    const report = analyzeDependencyRiskPreflight(graph, scenario(source));
    expect(report.assessment).toBe("INCOMPLETE");
    expect(report.evidenceCompleteness).toBe("INCOMPLETE");
    expect(report.impactedBlocks.map(item => ({
      chainId: item.chainId,
      blockNumber: item.blockNumber,
      blockHash: item.blockHash,
    }))).toEqual([{
      chainId: source.chainId,
      blockNumber: source.blockNumber,
      blockHash: source.blockHash,
    }]);
    expect(report.uncertainDependencies).toHaveLength(1);
    expect(report.findings[0]?.type).toBe("UNCERTAIN_DEPENDENCY_EXPOSURE");
  });

  it("reports missing graph evidence rather than claiming no exposure", () => {
    const graph = new DependencyGraph();
    const unregistered = block("10", 100n, 1);
    const report = analyzeDependencyRiskPreflight(graph, scenario(unregistered));

    expect(report.assessment).toBe("INCOMPLETE");
    expect(report.uncertaintyReasons).toContain("UNREGISTERED_REORGED_BLOCK");
    expect(report.findings[0]?.type).toBe("UNREGISTERED_REORGED_BLOCK");
  });

  it("uses NO_EXPOSURE_OBSERVED only for complete graph evidence and never calls it safe", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    graph.addBlock(source);
    const report = analyzeDependencyRiskPreflight(graph, scenario(source));

    expect(report.assessment).toBe("NO_EXPOSURE_OBSERVED");
    expect(report.evidenceCompleteness).toBe("COMPLETE");
    expect(report.confirmedDependencies).toEqual([]);
    expect(report.limitations.join(" ")).toContain("not a SAFE");
  });

  it("produces deterministic reports for reordered graph insertion and scenario inputs", () => {
    const a = block("10", 100n, 1);
    const b = block("20", 200n, 2);
    const c = block("30", 300n, 3);
    const first = new DependencyGraph();
    const second = new DependencyGraph();
    for (const item of [a, b, c]) first.addBlock(item);
    for (const item of [c, a, b]) second.addBlock(item);
    first.addDependency(dependency(a, b, 0));
    first.addDependency(dependency(b, c, 1));
    second.addDependency(dependency(b, c, 1));
    second.addDependency(dependency(a, b, 0));

    const one = analyzeDependencyRiskPreflight(first, scenario(a));
    const two = analyzeDependencyRiskPreflight(second, scenario(a));
    expect(JSON.stringify(one, (_key, value) =>
      typeof value === "bigint" ? value.toString() : value,
    )).toBe(JSON.stringify(two, (_key, value) =>
      typeof value === "bigint" ? value.toString() : value,
    ));
  });

  it("rejects empty scenario inputs", () => {
    const graph = new DependencyGraph();
    expect(() => analyzeDependencyRiskPreflight(graph, {
      id: "scenario",
      description: "empty",
      hypotheticalReorgedBlocks: [],
    })).toThrow("At least one");
  });
});


  it("reports conflicting evidence as uncertain and does not propagate through it", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    const dependent = block("20", 200n, 2);
    graph.addBlock(source);
    graph.addBlock(dependent);
    graph.addDependency(dependency(source, dependent, 0, "CONFLICTING"));

    const report = analyzeDependencyRiskPreflight(graph, scenario(source));
    expect(report.assessment).toBe("INCOMPLETE");
    expect(report.impactedBlocks).toHaveLength(1);
    expect(report.uncertainDependencies[0]?.evidenceStatus).toBe("CONFLICTING");
  });

  it("terminates deterministically on confirmed dependency cycles", () => {
    const graph = new DependencyGraph();
    const a = block("10", 100n, 1);
    const b = block("20", 200n, 2);
    graph.addBlock(a);
    graph.addBlock(b);
    graph.addDependency(dependency(a, b, 0));
    graph.addDependency(dependency(b, a, 1));

    const report = analyzeDependencyRiskPreflight(graph, scenario(a));
    expect(report.assessment).toBe("EXPOSURE_IDENTIFIED");
    expect(report.impactedBlocks).toHaveLength(2);
    expect(report.confirmedDependencies).toHaveLength(2);
  });
