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

  it("does not treat local-safe as cross-chain safe", () => {
    const graph = new DependencyGraph();
    const a = block("10", 1n, 1);
    graph.addBlock(a);

    const report = analyzeSafety(
      graph,
      [observation(a, { label: "local-safe" })],
      "safe",
    );

    expect(report.state).toBe("UNSAFE");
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
});
