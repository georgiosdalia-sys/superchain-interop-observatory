import { describe, expect, it } from "vitest";

import type { BlockNode, BlockRef, DependencyEdge } from "../domain/types.js";
import { DependencyGraph } from "../graph/dependency-graph.js";
import { analyzeDependencyRiskPreflight } from "../risk/dependency-risk-preflight.js";
import {
  compareRecoveryScenarios,
  projectRecoveryScenario,
} from "./prediction-recovery.js";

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
function edge(source: BlockRef, dependent: BlockRef, status: DependencyEdge["evidenceStatus"]): DependencyEdge {
  return {
    source,
    dependent,
    messageIdentifier: {
      origin: "0x1111111111111111111111111111111111111111",
      blockNumber: source.blockNumber,
      logIndex: 0,
      timestamp: Number(source.blockNumber),
      chainId: source.chainId,
    },
    origin: "MESSAGE_RELAY",
    evidenceStatus: status,
  };
}
function preflight(
  id: string,
  graph: DependencyGraph,
  root: BlockRef,
) {
  return analyzeDependencyRiskPreflight(graph, {
    id,
    description: "Conditional reorganization scenario " + id,
    hypotheticalReorgedBlocks: [root],
  });
}

describe("prediction and recovery intelligence", () => {
  it("projects conditional impact and read-only recovery guidance for confirmed exposure", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    const dependent = block("20", 200n, 2);
    graph.addBlock(source);
    graph.addBlock(dependent);
    graph.addDependency(edge(source, dependent, "CONFIRMED"));

    const projection = projectRecoveryScenario(preflight("scenario-impact", graph, source));
    expect(projection.status).toBe("CONDITIONAL_IMPACT");
    expect(projection.affectedBlocks).toHaveLength(2);
    expect(projection.confirmedDependencyCount).toBe(1);
    expect(projection.guidance).toContain("REPLAY_AFFECTED_DEPENDENCIES");
    expect(projection.limitations.join(" ")).toContain("No probability");
  });

  it("keeps incomplete evidence unresolved and requests evidence recollection", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    const dependent = block("20", 200n, 2);
    graph.addBlock(source);
    graph.addBlock(dependent);
    graph.addDependency(edge(source, dependent, "UNKNOWN"));

    const projection = projectRecoveryScenario(preflight("scenario-unknown", graph, source));
    expect(projection.status).toBe("UNRESOLVED");
    expect(projection.evidenceCompleteness).toBe("INCOMPLETE");
    expect(projection.guidance).toContain("RECOLLECT_MISSING_EVIDENCE");
  });

  it("does not turn absence of observed exposure into a SAFE prediction", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    graph.addBlock(source);

    const projection = projectRecoveryScenario(preflight("scenario-empty", graph, source));
    expect(projection.status).toBe("NO_EXPOSURE_OBSERVED");
    expect(projection.conditionalStatement).toContain("No confirmed dependency exposure");
    expect(projection.limitations.join(" ")).toContain("not a SAFE");
  });

  it("compares alternative scenarios by explicit evidence and impact counts, without ranking", () => {
    const graph = new DependencyGraph();
    const sourceA = block("10", 100n, 1);
    const dependentA = block("20", 200n, 2);
    const sourceB = block("30", 300n, 3);
    graph.addBlock(sourceA);
    graph.addBlock(dependentA);
    graph.addBlock(sourceB);
    graph.addDependency(edge(sourceA, dependentA, "CONFIRMED"));

    const a = projectRecoveryScenario(preflight("scenario-b", graph, sourceA));
    const b = projectRecoveryScenario(preflight("scenario-a", graph, sourceB));
    const comparison = compareRecoveryScenarios([a, b]);

    expect(comparison.comparisons.map(item => item.scenarioId)).toEqual([
      "scenario-a",
      "scenario-b",
    ]);
    expect(comparison.comparisons.map(item => item.affectedBlockCount)).toEqual([1, 2]);
    expect(comparison.comparisonBasis.join(" ")).toContain("not probability or risk scores");
  });

  it("rejects duplicate scenario IDs in comparison", () => {
    const graph = new DependencyGraph();
    const source = block("10", 100n, 1);
    graph.addBlock(source);
    const item = projectRecoveryScenario(preflight("same", graph, source));
    expect(() => compareRecoveryScenarios([item, item])).toThrow("unique");
  });
});
