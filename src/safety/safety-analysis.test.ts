import { describe, expect, it } from "vitest";
import { DependencyGraph } from "../graph/dependency-graph.js";
import type { BlockNode } from "../domain/types.js";
import { analyzeSafety } from "./safety-analysis.js";
import type { SafetyObservation } from "./safety-analysis.js";

function block(chainId: string, number: bigint, hash: number): BlockNode {
  return {
    chainId,
    blockNumber: number,
    blockHash: `0x${hash.toString(16).padStart(64, "0")}`,
    parentHash: `0x${"0".repeat(64)}`,
    timestamp: Number(number),
  };
}

function observation(
  value: BlockNode,
  overrides: Partial<SafetyObservation> = {},
): SafetyObservation {
  return {
    block: value,
    label: "safe",
    source: "test-provider",
    observedAt: "2026-12-25T10:00:00.000Z",
    evidenceStatus: "CONFIRMED",
    canonicality: "CANONICAL",
    ...overrides,
  };
}

describe("M4 safety analysis", () => {
  it("supports a confirmed canonical block in the safe view", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    graph.addBlock(a);

    const report = analyzeSafety(graph, [observation(a)], "safe");

    expect(report.state).toBe("SUPPORTED");
    expect(report.blocks[0]?.state).toBe("SUPPORTED");
  });

  it("does not treat a missing observation as safe", () => {
    const graph = new DependencyGraph();
    graph.addBlock(block("10", 1n, 1));

    const report = analyzeSafety(graph, [], "safe");

    expect(report.state).toBe("UNKNOWN");
    expect(report.blocks[0]?.reasons).toContain("MISSING_SAFETY_OBSERVATION");
  });

  it("preserves conflicting safety observations as inconclusive", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    graph.addBlock(a);

    const report = analyzeSafety(
      graph,
      [
        observation(a),
        observation(a, { label: "unsafe", source: "second-provider" }),
      ],
      "safe",
    );

    expect(report.state).toBe("INCONCLUSIVE");
    expect(report.incidents.some(x => x.type === "OBSERVATION_CONFLICT")).toBe(true);
  });

  it("does not support a block with incomplete evidence", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    graph.addBlock(a);

    const report = analyzeSafety(
      graph,
      [observation(a, { evidenceStatus: "INCOMPLETE" })],
      "safe",
    );

    expect(report.state).toBe("UNKNOWN");
  });

  it("keeps local-safe distinct from explicitly unsafe in the safe view", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    graph.addBlock(a);

    const report = analyzeSafety(
      graph,
      [observation(a, { label: "local-safe" })],
      "safe",
    );

    expect(report.state).toBe("UNKNOWN");
    expect(report.blocks[0]?.reasons).toContain("LABEL_BELOW_VIEW_THRESHOLD");
  });

  it("marks a non-canonical block invalid", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    graph.addBlock(a);

    const report = analyzeSafety(
      graph,
      [observation(a, { canonicality: "NON_CANONICAL" })],
      "safe",
    );

    expect(report.state).toBe("INVALID");
  });
  it("propagates unsupported dependencies through a chain independent of edge insertion order", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1), b = block("20", 2n, 2), c = block("30", 3n, 3);
    graph.addBlock(a); graph.addBlock(b); graph.addBlock(c);
    const edge = (source: BlockNode, dependent: BlockNode) => ({
      source, dependent,
      messageIdentifier: {
        origin: `0x${"1".repeat(40)}` as `0x${string}`,
        blockNumber: 1n, logIndex: 0, timestamp: 1, chainId: source.chainId,
      },
      origin: "MESSAGE_RELAY" as const,
      evidenceStatus: "CONFIRMED" as const,
    });
    graph.addDependency(edge(b, c));
    graph.addDependency(edge(a, b));
    const report = analyzeSafety(graph, [
      observation(a, { label: "unsafe" }), observation(b), observation(c),
    ], "safe");
    expect(report.blocks.find(x => x.block.chainId === "20")?.state).toBe("UNKNOWN");
    expect(report.blocks.find(x => x.block.chainId === "30")?.state).toBe("UNKNOWN");
    expect(report.blocks.find(x => x.block.chainId === "30")?.reasons)
      .toContain("DEPENDENCY_NOT_SUPPORTED");
  });

  it("keeps a fully supported self-referential dependency supported and reports the cycle", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    graph.addBlock(a);
    graph.addDependency({
      source: a, dependent: a,
      messageIdentifier: {
        origin: `0x${"1".repeat(40)}` as `0x${string}`,
        blockNumber: 1n, logIndex: 0, timestamp: 1, chainId: a.chainId,
      },
      origin: "MESSAGE_RELAY",
      evidenceStatus: "CONFIRMED",
    });
    const report = analyzeSafety(graph, [observation(a)], "safe");
    expect(report.blocks[0]?.state).toBe("SUPPORTED");
    expect(report.incidents.some(x => x.type === "DEPENDENCY_CYCLE")).toBe(true);
  });

  it("escalates an already unknown dependent when a later dependency is proven invalid", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 1), dependent = block("20", 2n, 2);
    graph.addBlock(source); graph.addBlock(dependent);
    graph.addDependency({
      source, dependent,
      messageIdentifier: {
        origin: `0x${"1".repeat(40)}` as `0x${string}`,
        blockNumber: 1n, logIndex: 0, timestamp: 1, chainId: source.chainId,
      },
      origin: "MESSAGE_RELAY",
      evidenceStatus: "CONFIRMED",
    });
    const report = analyzeSafety(graph, [
      observation(source, { canonicality: "NON_CANONICAL" }),
      observation(dependent, { evidenceStatus: "INCOMPLETE" }),
    ], "safe");
    expect(report.blocks.find(x => x.block.chainId === "20")?.state).toBe("INVALID");
    expect(report.blocks.find(x => x.block.chainId === "20")?.reasons)
      .toContain("DEPENDENCY_NOT_SUPPORTED");
  });

});


describe("M5 deterministic replay", () => {
  it("produces byte-identical reports for identical evidence inserted in different orders", () => {
    const a = block("10", 1n, 1);
    const b = block("20", 2n, 2);
    const c = block("30", 3n, 3);
    const makeEdge = (source: BlockNode, dependent: BlockNode) => ({
      source,
      dependent,
      messageIdentifier: {
        origin: `0x${"2".repeat(40)}` as `0x${string}`,
        blockNumber: source.blockNumber,
        logIndex: 0,
        timestamp: Number(source.blockNumber),
        chainId: source.chainId,
      },
      origin: "MESSAGE_RELAY" as const,
      evidenceStatus: "CONFIRMED" as const,
    });
    const first = new DependencyGraph();
    [a, b, c].forEach(value => first.addBlock(value));
    first.addDependency(makeEdge(a, b));
    first.addDependency(makeEdge(b, c));

    const second = new DependencyGraph();
    [c, b, a].forEach(value => second.addBlock(value));
    second.addDependency(makeEdge(b, c));
    second.addDependency(makeEdge(a, b));

    const evidence = [observation(a), observation(b), observation(c)];
    const firstReport = analyzeSafety(first, evidence, "safe");
    const replayReport = analyzeSafety(second, [...evidence].reverse(), "safe");

    const serialize = (value: unknown) => JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? item.toString() : item,
    );
    expect(serialize(replayReport)).toBe(serialize(firstReport));
  });
});


describe("M5 classification controls", () => {
  it("preserves a fully evidenced safe dependency chain as supported", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 11);
    const dependent = block("20", 2n, 12);
    graph.addBlock(source);
    graph.addBlock(dependent);
    graph.addDependency({
      source,
      dependent,
      messageIdentifier: {
        origin: `0x${"3".repeat(40)}` as `0x${string}`,
        blockNumber: source.blockNumber,
        logIndex: 0,
        timestamp: Number(source.blockNumber),
        chainId: source.chainId,
      },
      origin: "MESSAGE_RELAY",
      evidenceStatus: "CONFIRMED",
    });

    const report = analyzeSafety(
      graph,
      [observation(source), observation(dependent)],
      "safe",
    );

    expect(report.state).toBe("SUPPORTED");
    expect(report.blocks.map(item => item.state)).toEqual([
      "SUPPORTED",
      "SUPPORTED",
    ]);
    expect(report.incidents.filter(item => item.type === "DEPENDENCY_OUTSIDE_VIEW"))
      .toEqual([]);
  });

  it("does not promote a conflicting source observation through a confirmed dependency", () => {
    const graph = new DependencyGraph();
    const source = block("10", 1n, 21);
    const dependent = block("20", 2n, 22);
    graph.addBlock(source);
    graph.addBlock(dependent);
    graph.addDependency({
      source,
      dependent,
      messageIdentifier: {
        origin: `0x${"4".repeat(40)}` as `0x${string}`,
        blockNumber: source.blockNumber,
        logIndex: 0,
        timestamp: Number(source.blockNumber),
        chainId: source.chainId,
      },
      origin: "MESSAGE_RELAY",
      evidenceStatus: "CONFIRMED",
    });

    const report = analyzeSafety(
      graph,
      [
        observation(source),
        observation(source, { label: "unsafe", source: "second-provider" }),
        observation(dependent),
      ],
      "safe",
    );

    expect(report.blocks.find(item => item.block.chainId === "10")?.state)
      .toBe("INCONCLUSIVE");
    expect(report.blocks.find(item => item.block.chainId === "20")?.state)
      .toBe("UNKNOWN");
    expect(report.state).toBe("INCONCLUSIVE");
  });
});
