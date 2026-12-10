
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
    evidenceStatus: "CONFIRMED",
  };
}

describe("DependencyGraph immutability", () => {
  it("does not retain mutable references to added blocks", () => {
    const graph = new DependencyGraph();
    const original = block("10", 1n, 1, 0);

    graph.addBlock(original);

    original.timestamp = 999;

    expect(graph.getBlock(original)?.timestamp).toBe(1);
  });

  it("does not expose internal block references", () => {
    const graph = new DependencyGraph();
    const original = block("10", 1n, 1, 0);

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

  it("does not retain mutable references to added dependencies", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);
    const edge = dependency(source, dependent);

    graph.addDependency(edge);

    edge.source.blockHash = hash(99);
    edge.messageIdentifier.logIndex = 99;

    const stored = graph.getDependencies()[0];

    expect(stored).toBeDefined();
    expect(stored?.source.blockHash).toBe(hash(1));
    expect(stored?.messageIdentifier.logIndex).toBe(0);
  });

  it("does not expose internal dependency references through snapshots", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);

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
  it("reports dependency endpoints missing from the graph", () => {
    const graph = new DependencyGraph();

    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);

    graph.addDependency(dependency(source, dependent));

    expect(graph.getMissingDependencyBlocks()).toEqual([
      source,
      dependent,
    ]);
  });});  it("preserves dependency observations with different evidence statuses", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 1, 0);
    const dependent = block("20", 1n, 2, 0);

    const confirmed = dependency(source, dependent);
    const conflicting = {
      ...dependency(source, dependent),
      evidenceStatus: "CONFLICTING" as const,
    };

    graph.addDependency(confirmed);
    graph.addDependency(conflicting);

    expect(graph.getDependencies()).toHaveLength(2);
    expect(
      graph.getDependencies().map((edge) => edge.evidenceStatus).sort(),
    ).toEqual(["CONFIRMED", "CONFLICTING"]);
  });
