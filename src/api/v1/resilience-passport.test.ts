import { describe, expect, it } from "vitest";

import type { BlockNode, DependencyEdge } from "../../domain/types.js";
import { DependencyGraph } from "../../graph/dependency-graph.js";
import { analyzeDependencyRiskPreflight } from "../../risk/dependency-risk-preflight.js";
import { projectRecoveryScenario } from "../../recovery/prediction-recovery.js";
import {
  createResiliencePassport,
  PublicObservatoryReadModel,
  type ResiliencePassport,
} from "./resilience-passport.js";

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
function passport(id: string, issuedAt: string, chainId = "10"): ResiliencePassport {
  const graph = new DependencyGraph();
  const source = block(chainId, 100n, 1);
  const dependent = block("20", 200n, 2);
  graph.addBlock(source);
  graph.addBlock(dependent);
  const edge: DependencyEdge = {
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
  graph.addDependency(edge);
  const preflight = analyzeDependencyRiskPreflight(graph, {
    id: "scenario-" + id,
    description: "Public passport fixture",
    hypotheticalReorgedBlocks: [source],
  });
  const projection = projectRecoveryScenario(preflight);
  return createResiliencePassport({
    passportId: id,
    issuedAt,
    preflight,
    projection,
  });
}

describe("resilience passport and public read model", () => {
  it("creates a versioned evidence-backed passport without a numeric score", () => {
    const result = passport("passport-1", "2026-12-26T12:00:00.000Z");
    expect(result.passportType).toBe("SIO_RESILIENCE_PASSPORT");
    expect(result.schemaVersion).toBe("1.0.0");
    expect(result.assessment).toBe("EXPOSURE_IDENTIFIED");
    expect(result.conditionalProjection.status).toBe("CONDITIONAL_IMPACT");
    expect("score" in result).toBe(false);
    expect(result.evidenceReferences).toHaveLength(1);
    expect(result.subject.chainIds).toEqual(["10", "20"]);
  });

  it("rejects invalid issue time and mismatched projection scenario", () => {
    const result = passport("passport-2", "2026-12-26T12:00:00.000Z");
    const graph = new DependencyGraph();
    const source = block("10", 1n, 3);
    graph.addBlock(source);
    const preflight = analyzeDependencyRiskPreflight(graph, {
      id: "expected",
      description: "Expected",
      hypotheticalReorgedBlocks: [source],
    });
    const projection = projectRecoveryScenario(preflight);

    expect(() => createResiliencePassport({
      passportId: "bad-time",
      issuedAt: "not-a-date",
      preflight,
      projection,
    })).toThrow("timestamp");
    expect(() => createResiliencePassport({
      passportId: "bad-scenario",
      issuedAt: "2026-12-26T12:00:00.000Z",
      preflight,
      projection: { ...projection, sourcePreflightId: "different" },
    })).toThrow("must match");
    expect(result.passportId).toBe("passport-2");
  });

  it("lists passports deterministically with chain filter and pagination", () => {
    const older = passport("older", "2026-12-25T12:00:00.000Z", "10");
    const newer = passport("newer", "2026-12-26T12:00:00.000Z", "30");
    const sameTime = passport("alpha", "2026-12-26T12:00:00.000Z", "10");
    const readModel = new PublicObservatoryReadModel([older, newer, sameTime]);

    const firstPage = readModel.listPassports({ limit: 2 });
    expect(firstPage.total).toBe(3);
    expect(firstPage.items.map(item => item.passportId)).toEqual(["alpha", "newer"]);

    const filtered = readModel.listPassports({ chainId: "10" });
    expect(filtered.items.map(item => item.passportId)).toEqual(["alpha", "older"]);

    const secondPage = readModel.listPassports({ limit: 2, offset: 2 });
    expect(secondPage.items.map(item => item.passportId)).toEqual(["older"]);
  });

  it("returns defensive copies and rejects duplicate passport IDs", () => {
    const item = passport("copy", "2026-12-26T12:00:00.000Z");
    const readModel = new PublicObservatoryReadModel([item]);
    const returned = readModel.getPassport("copy");
    if (!returned) throw new Error("expected passport");
    returned.subject.chainIds.push("999");
    expect(readModel.getPassport("copy")?.subject.chainIds).not.toContain("999");

    expect(() => new PublicObservatoryReadModel([item, item]))
      .toThrow("unique");
  });

  it("validates pagination bounds", () => {
    const readModel = new PublicObservatoryReadModel([]);
    expect(() => readModel.listPassports({ limit: 0 })).toThrow("limit");
    expect(() => readModel.listPassports({ offset: -1 })).toThrow("offset");
  });
});
