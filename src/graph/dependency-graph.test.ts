import { describe, expect, it } from "vitest";

import type {
  BlockNode,
  BlockRef,
  DependencyEdge,
} from "../domain/types.js";

import { DependencyGraph } from "./dependency-graph.js";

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
  evidenceStatus: DependencyEdge["evidenceStatus"] = "CONFIRMED",
): DependencyEdge {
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
    evidenceStatus,
  };
}

function refKey(ref: BlockRef): string {
  return `${ref.chainId}:${ref.blockNumber}:${ref.blockHash}`;
}

function normalizeComponents(
  components: readonly (readonly BlockRef[])[],
): string[][] {
  return components
    .map((component) => component.map(refKey).sort())
    .sort((a, b) => a.join("|").localeCompare(b.join("|")));
}

describe("DependencyGraph", () => {
  describe("immutability", () => {
    it("does not retain mutable references to added blocks", () => {
      const graph = new DependencyGraph();
      const original = block("10", 1n, 1);

      graph.addBlock(original);
      original.timestamp = 999;

      expect(graph.getBlock(original)?.timestamp).toBe(1);
    });

    it("does not expose internal block references", () => {
      const graph = new DependencyGraph();
      const original = block("10", 1n, 1);

      graph.addBlock(original);
      const retrieved = graph.getBlock(original);

      expect(retrieved).toBeDefined();
      if (retrieved === undefined) {
        throw new Error("Expected stored block");
      }

      retrieved.timestamp = 999;

      expect(graph.getBlock(original)?.timestamp).toBe(1);
      expect(graph.snapshot().blocks[0]?.timestamp).toBe(1);
    });

    it("does not retain mutable dependency references", () => {
      const graph = new DependencyGraph();
      const source = block("10", 1n, 1);
      const dependent = block("20", 1n, 2);
      const edge = dependency(source, dependent);

      graph.addDependency(edge);
      edge.source.blockHash = hash(99);
      edge.messageIdentifier.logIndex = 99;

      const stored = graph.getDependencies()[0];

      expect(stored?.source.blockHash).toBe(hash(1));
      expect(stored?.messageIdentifier.logIndex).toBe(0);
    });

    it("does not expose internal dependencies through snapshots", () => {
      const graph = new DependencyGraph();
      const source = block("10", 1n, 1);
      const dependent = block("20", 1n, 2);

      graph.addDependency(dependency(source, dependent));

      const snapshot = graph.snapshot();
      const edge = snapshot.dependencies[0];

      expect(edge).toBeDefined();
      if (edge === undefined) {
        throw new Error("Expected stored dependency");
      }

      edge.dependent.blockHash = hash(99);
      edge.messageIdentifier.timestamp = 999;

      const stored = graph.getDependencies()[0];

      expect(stored?.dependent.blockHash).toBe(hash(2));
      expect(stored?.messageIdentifier.timestamp).toBe(1);
    });
  });

  describe("dependency evidence", () => {
    it("reports missing dependency endpoints", () => {
      const graph = new DependencyGraph();
      const source = block("10", 1n, 1);
      const dependent = block("20", 1n, 2);

      graph.addDependency(dependency(source, dependent));

      expect(graph.getMissingDependencyBlocks()).toHaveLength(2);
    });

    it("preserves observations with different evidence statuses", () => {
      const graph = new DependencyGraph();
      const source = block("10", 1n, 1);
      const dependent = block("20", 1n, 2);

      graph.addDependency(dependency(source, dependent, "CONFIRMED"));
      graph.addDependency(dependency(source, dependent, "CONFLICTING"));

      expect(graph.getDependencies()).toHaveLength(2);
      expect(
        graph.getDependencies()
          .map((edge) => edge.evidenceStatus)
          .sort(),
      ).toEqual(["CONFIRMED", "CONFLICTING"]);
    });
  });

  describe("parent-child relationships", () => {
    it("detects a parent and child on the same chain", () => {
      const graph = new DependencyGraph();
      const parent = block("10", 1n, 1);
      const child = block("10", 2n, 2, 1);

      graph.addBlock(parent);
      graph.addBlock(child);

      expect(graph.getParentChildRelationships()).toEqual([
        {
          parent: {
            chainId: parent.chainId,
            blockNumber: parent.blockNumber,
            blockHash: parent.blockHash,
          },
          child: {
            chainId: child.chainId,
            blockNumber: child.blockNumber,
            blockHash: child.blockHash,
          },
        },
      ]);
    });

    it("does not match parent hashes across different chains", () => {
      const graph = new DependencyGraph();
      const parent = block("10", 1n, 1);
      const child = block("20", 2n, 2, 1);

      graph.addBlock(parent);
      graph.addBlock(child);

      expect(graph.getParentChildRelationships()).toHaveLength(0);
      expect(graph.getMissingParentReferences()).toHaveLength(1);
    });

    it("reports a missing parent reference", () => {
      const graph = new DependencyGraph();
      const child = block("10", 2n, 2, 1);

      graph.addBlock(child);

      expect(graph.getMissingParentReferences()).toEqual([
        {
          chainId: "10",
          parentHash: hash(1),
          child: {
            chainId: child.chainId,
            blockNumber: child.blockNumber,
            blockHash: child.blockHash,
          },
        },
      ]);
    });

    it("does not report a zero parent hash as missing", () => {
      const graph = new DependencyGraph();
      const genesis = block("10", 0n, 1);

      graph.addBlock(genesis);

      expect(graph.getMissingParentReferences()).toHaveLength(0);
    });

    it("returns parent-child relationships in deterministic order", () => {
      const parentA = block("10", 1n, 1);
      const childA = block("10", 2n, 2, 1);
      const parentB = block("20", 1n, 3);
      const childB = block("20", 2n, 4, 3);

      const first = new DependencyGraph();
      first.addBlock(parentA);
      first.addBlock(childA);
      first.addBlock(parentB);
      first.addBlock(childB);

      const second = new DependencyGraph();
      second.addBlock(childB);
      second.addBlock(parentB);
      second.addBlock(childA);
      second.addBlock(parentA);

      const firstResult = first.getParentChildRelationships();
      const secondResult = second.getParentChildRelationships();

      expect(firstResult).toEqual(secondResult);
      expect(firstResult.map((item) => refKey(item.child))).toEqual(
        [childA, childB].map(refKey).sort(),
      );
    });

    it("includes parent relationships and missing parents in graph stats", () => {
      const graph = new DependencyGraph();
      const parent = block("10", 1n, 1);
      const child = block("10", 2n, 2, 1);
      const orphan = block("20", 3n, 3, 99);

      graph.addBlock(parent);
      graph.addBlock(child);
      graph.addBlock(orphan);

      expect(graph.getStats()).toEqual({
        blockCount: 3,
        dependencyCount: 0,
        parentChildRelationshipCount: 1,
        missingParentReferenceCount: 1,
      });
    });
  });

  describe("strongly connected components", () => {
    it("detects cycles and isolated blocks", () => {
      const graph = new DependencyGraph();
      const a = block("10", 1n, 1);
      const b = block("20", 1n, 2);
      const c = block("30", 1n, 3);

      graph.addBlock(a);
      graph.addBlock(b);
      graph.addBlock(c);
      graph.addDependency(dependency(a, b));
      graph.addDependency(dependency(b, a));

      const components = normalizeComponents(
        graph.getStronglyConnectedComponents(),
      );

      expect(components).toEqual(
        [[refKey(a), refKey(b)].sort(), [refKey(c)]].sort(
          (x, y) => x.join("|").localeCompare(y.join("|")),
        ),
      );
    });

    it("includes missing dependency endpoints as vertices", () => {
      const graph = new DependencyGraph();
      const source = block("10", 1n, 1);
      const dependent = block("20", 1n, 2);

      graph.addDependency(dependency(source, dependent));

      expect(
        normalizeComponents(graph.getStronglyConnectedComponents()),
      ).toEqual([[refKey(source)], [refKey(dependent)]].sort(
        (a, b) => a.join("|").localeCompare(b.join("|")),
      ));
    });

    it("returns deterministic results regardless of insertion order", () => {
      const a = block("10", 1n, 1);
      const b = block("20", 1n, 2);
      const c = block("30", 1n, 3);
      const d = block("40", 1n, 4);

      const first = new DependencyGraph();
      first.addBlock(a);
      first.addBlock(b);
      first.addBlock(c);
      first.addBlock(d);
      first.addDependency(dependency(a, b));
      first.addDependency(dependency(b, a));
      first.addDependency(dependency(c, d));

      const second = new DependencyGraph();
      second.addBlock(d);
      second.addBlock(c);
      second.addBlock(b);
      second.addBlock(a);
      second.addDependency(dependency(c, d));
      second.addDependency(dependency(b, a));
      second.addDependency(dependency(a, b));

      expect(
        normalizeComponents(first.getStronglyConnectedComponents()),
      ).toEqual(
        normalizeComponents(second.getStronglyConnectedComponents()),
      );
    });

    it("handles a large graph without recursive stack overflow", () => {
      const graph = new DependencyGraph();
      const size = 2000;
      const blocks: BlockNode[] = [];

      for (let i = 0; i < size; i += 1) {
        blocks.push(block("10", BigInt(i), i + 1, i));
      }

      for (const item of blocks) {
        graph.addBlock(item);
      }

      for (let i = 0; i < size - 1; i += 1) {
        const source = blocks[i];
        const dependent = blocks[i + 1];

        if (source !== undefined && dependent !== undefined) {
          graph.addDependency(dependency(source, dependent));
        }
      }

      expect(graph.getStronglyConnectedComponents()).toHaveLength(size);
    });
  });
});


describe("indexed dependency traversal", () => {
  it("returns all reachable blocks in deterministic order and handles cycles", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    const b = block("20", 1n, 2);
    const c = block("30", 1n, 3);
    const d = block("40", 1n, 4);
    graph.addBlock(a);
    graph.addBlock(b);
    graph.addBlock(c);
    graph.addBlock(d);
    graph.addDependency(dependency(a, b));
    graph.addDependency(dependency(b, c));
    graph.addDependency(dependency(c, a));

    expect(graph.getReachableBlocks(a).map(refKey)).toEqual(
      [a, b, c].map(refKey).sort(),
    );
  });

  it("keeps outgoing and incoming indexes consistent when edges are replaced or cleared", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    const b = block("20", 1n, 2);
    const edge = dependency(a, b, "CONFIRMED");
    graph.addDependency(edge);
    graph.addDependency({ ...edge, evidenceStatus: "CONFLICTING" });

    expect(graph.getOutgoingDependencies(a)).toHaveLength(2);
    expect(graph.getIncomingDependencies(b)).toHaveLength(2);
    expect(graph.getReachableBlocks(a)).toHaveLength(2);

    graph.clear();

    expect(graph.getOutgoingDependencies(a)).toEqual([]);
    expect(graph.getIncomingDependencies(b)).toEqual([]);
    expect(graph.getReachableBlocks(a)).toEqual([a]);
  });
});
