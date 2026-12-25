import { describe, expect, it } from "vitest";

import type {
  BlockNode,
  BlockRef,
  DependencyEdge,
} from "../domain/types.js";

import { DependencyGraph } from "./dependency-graph.js";
import { analyzeReorgImpact } from "./reorg-impact.js";

function hash(value: number): `0x${string}` {
  return `0x${value.toString(16).padStart(64, "0")}`;
}

function block(
  chainId: string,
  blockNumber: bigint,
  hashValue: number,
  parentHashValue: number,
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
    evidenceStatus: "CONFIRMED",
  };
}

describe("analyzeReorgImpact", () => {
  it("includes descendants and cross-chain dependents", () => {
    const graph = new DependencyGraph();

    const a1 = block("10", 1n, 1, 0);
    const a2 = block("10", 2n, 2, 1);
    const b1 = block("20", 1n, 3, 0);
    const b2 = block("20", 2n, 4, 3);
    const c1 = block("30", 1n, 5, 0);
    const isolated = block("40", 1n, 6, 0);

    for (const item of [a1, a2, b1, b2, c1, isolated]) {
      graph.addBlock(item);
    }

    graph.addDependency(dependency(a2, b1, 0));
    graph.addDependency(dependency(b1, c1, 1));

    const result = analyzeReorgImpact(graph, [a1]);

    expect(result.impactedBlockCount).toBe(5);
    expect(result.impactedDependencyCount).toBe(2);

    expect(result.impactedBlocks).toContainEqual(a1);
    expect(result.impactedBlocks).toContainEqual(a2);
    expect(result.impactedBlocks).toContainEqual(b1);
    expect(result.impactedBlocks).toContainEqual(b2);
    expect(result.impactedBlocks).toContainEqual(c1);

    expect(result.impactedBlocks).not.toContainEqual(isolated);
  });

  it("returns empty results when no blocks are supplied", () => {
    const graph = new DependencyGraph();

    const result = analyzeReorgImpact(graph, []);

    expect(result.impactedBlocks).toEqual([]);
    expect(result.impactedDependencies).toEqual([]);
    expect(result.impactedBlockCount).toBe(0);
    expect(result.impactedDependencyCount).toBe(0);
  });

  it("includes dependencies touching impacted blocks", () => {
    const graph = new DependencyGraph();

    const source = block("10", 1n, 1, 0);
    const impacted = block("20", 1n, 2, 0);
    const unrelated = block("30", 1n, 3, 0);

    graph.addBlock(source);
    graph.addBlock(impacted);
    graph.addBlock(unrelated);

    graph.addDependency(dependency(source, impacted, 0));

    const result = analyzeReorgImpact(graph, [impacted]);

    expect(result.impactedBlockCount).toBe(1);
    expect(result.impactedDependencyCount).toBe(1);
  });

  it("does not propagate through UNKNOWN dependencies", () => {
    const graph = new DependencyGraph();

    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);

    const edge = dependency(source, dependent, 0);
    edge.evidenceStatus = "UNKNOWN";

    graph.addDependency(edge);

    const result = analyzeReorgImpact(graph, [source]);

    expect(result.impactedBlocks).toEqual([source]);
    expect(result.impactedBlockCount).toBe(1);
    expect(result.confirmedDependencies).toEqual([]);
    expect(result.uncertainDependencies).toHaveLength(1);
    expect(result.uncertainDependencies[0]?.evidenceStatus).toBe("UNKNOWN");
  });

  it("does not propagate through CONFLICTING dependencies", () => {
    const graph = new DependencyGraph();

    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);

    const edge = dependency(source, dependent, 0);
    edge.evidenceStatus = "CONFLICTING";

    graph.addDependency(edge);

    const result = analyzeReorgImpact(graph, [source]);

    expect(result.impactedBlocks).toEqual([source]);
    expect(result.impactedBlockCount).toBe(1);
    expect(result.confirmedDependencies).toEqual([]);
    expect(result.uncertainDependencies).toHaveLength(1);
    expect(result.uncertainDependencies[0]?.evidenceStatus).toBe("CONFLICTING");
  });
  it("orders dependencies deterministically when message identifiers differ", () => {
    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);
    const first = new DependencyGraph();
    const second = new DependencyGraph();

    first.addDependency(dependency(source, dependent, 2));
    first.addDependency(dependency(source, dependent, 1));
    second.addDependency(dependency(source, dependent, 1));
    second.addDependency(dependency(source, dependent, 2));

    const firstResult = analyzeReorgImpact(first, [source]);
    const secondResult = analyzeReorgImpact(second, [source]);

    expect(firstResult.impactedDependencies.map((edge) => edge.messageIdentifier.logIndex)).toEqual([1, 2]);
    expect(secondResult.impactedDependencies).toEqual(firstResult.impactedDependencies);
  });
});

describe("reorg impact evidence completeness", () => {
  it("reports COMPLETE when all relevant evidence is present", () => {
    const graph = new DependencyGraph();
    const root = block("10", 1n, 1, 0);
    const child = block("10", 2n, 2, 1);

    graph.addBlock(root);
    graph.addBlock(child);

    const result = analyzeReorgImpact(graph, [root]);

    expect(result.analysisStatus).toBe("COMPLETE");
    expect(result.uncertaintyReasons).toEqual([]);
    expect(result.unregisteredReorgedBlocks).toEqual([]);
    expect(result.missingDependencyBlocks).toEqual([]);
    expect(result.missingParentReferences).toEqual([]);
  });

  it("reports an unregistered reorged block", () => {
    const graph = new DependencyGraph();
    const unknown = block("10", 1n, 1, 0);

    const result = analyzeReorgImpact(graph, [unknown]);

    expect(result.analysisStatus).toBe("INCOMPLETE");
    expect(result.unregisteredReorgedBlocks).toEqual([unknown]);
    expect(result.uncertaintyReasons).toContain(
      "UNREGISTERED_REORGED_BLOCK",
    );
  });

  it("reports missing dependency endpoints", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);

    graph.addDependency(dependency(source, dependent, 0));

    const result = analyzeReorgImpact(graph, [source]);

    expect(result.analysisStatus).toBe("INCOMPLETE");
    expect(result.missingDependencyBlocks).toContainEqual(source);
    expect(result.missingDependencyBlocks).toContainEqual(dependent);
    expect(result.uncertaintyReasons).toContain(
      "MISSING_DEPENDENCY_BLOCK",
    );
  });

  it("reports a missing parent reference for an impacted child", () => {
    const graph = new DependencyGraph();
    const child = block("10", 2n, 2, 99);

    graph.addBlock(child);

    const result = analyzeReorgImpact(graph, [child]);

    expect(result.analysisStatus).toBe("INCOMPLETE");
    expect(result.missingParentReferences).toHaveLength(1);
    expect(result.missingParentReferences[0]?.parentHash).toBe(hash(99));
    expect(result.uncertaintyReasons).toContain(
      "MISSING_PARENT_REFERENCE",
    );
  });

  it("marks uncertain dependency evidence as incomplete", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);

    graph.addBlock(source);
    graph.addBlock(dependent);

    const edge = dependency(source, dependent, 0);
    edge.evidenceStatus = "INCOMPLETE";
    graph.addDependency(edge);

    const result = analyzeReorgImpact(graph, [source]);

    expect(result.analysisStatus).toBe("INCOMPLETE");
    expect(result.uncertainDependencies).toHaveLength(1);
    expect(result.uncertaintyReasons).toContain(
      "UNCERTAIN_DEPENDENCY_EVIDENCE",
    );
  });
});

describe("reorg impact deterministic replay", () => {
  it("terminates safely when parent dependencies contain a cycle", () => {
    const graph = new DependencyGraph();

    const a = block("10", 1n, 1, 2);
    const b = block("10", 2n, 2, 1);

    graph.addBlock(a);
    graph.addBlock(b);

    const result = analyzeReorgImpact(graph, [a]);

    expect(result.impactedBlockCount).toBe(2);
    expect(result.impactedBlocks).toContainEqual(a);
    expect(result.impactedBlocks).toContainEqual(b);
  });

  it("produces identical results for reordered and duplicated inputs", () => {
    const graph = new DependencyGraph();

    const a = block("10", 1n, 1, 0);
    const b = block("10", 2n, 2, 1);
    const c = block("20", 1n, 3, 0);

    graph.addBlock(a);
    graph.addBlock(b);
    graph.addBlock(c);
    graph.addDependency(dependency(b, c, 0));

    const first = analyzeReorgImpact(graph, [a, b]);
    const second = analyzeReorgImpact(graph, [b, a, a]);

    expect(second).toEqual(first);
  });
});
