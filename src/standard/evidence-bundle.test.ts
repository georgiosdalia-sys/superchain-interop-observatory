import { describe, expect, it } from "vitest";

import type { BlockNode, DependencyEdge } from "../domain/types.js";
import {
  createEvidenceBundle,
  deserializeEvidenceBundle,
  serializeEvidenceBundle,
  validateEvidenceBundle,
} from "./evidence-bundle.js";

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
function fixture(reverse = false) {
  const a = block("10", 100n, 1);
  const b = block("20", 200n, 2);
  const edge: DependencyEdge = {
    source: a,
    dependent: b,
    messageIdentifier: {
      origin: "0x1111111111111111111111111111111111111111",
      blockNumber: 100n,
      logIndex: 3,
      timestamp: 100,
      chainId: "10",
    },
    origin: "MESSAGE_RELAY",
    evidenceStatus: "CONFIRMED",
  };
  return {
    blocks: reverse ? [b, a] : [a, b],
    dependencies: reverse ? [{ ...edge, source: b, dependent: a }] : [edge],
  };
}
const provenance = {
  adapterId: "fixture-rpc",
  adapterVersion: "1.2.0",
  collectedAt: "2026-12-26T12:00:00.000Z",
  sourceId: "fixture-source",
  sourceEndpoint: "https://rpc.example.test",
};

describe("SIO Evidence Bundle standard", () => {
  it("creates a versioned bundle with BigInt-safe decimal block numbers", () => {
    const bundle = createEvidenceBundle({
      bundleId: "bundle-001",
      createdAt: "2026-12-26T12:01:00.000Z",
      provenance,
      graph: fixture(),
    });
    expect(bundle.bundleType).toBe("SIO_EVIDENCE_BUNDLE");
    expect(bundle.schemaVersion).toBe("1.0.0");
    expect(bundle.graph.blocks[0]?.blockNumber).toBe("100");
    expect(bundle.graph.dependencies[0]?.messageIdentifier.blockNumber).toBe("100");
    expect(validateEvidenceBundle(bundle).valid).toBe(true);
  });

  it("serializes identically when graph insertion order changes", () => {
    const first = createEvidenceBundle({
      bundleId: "bundle-order",
      createdAt: "2026-12-26T12:01:00.000Z",
      provenance,
      graph: fixture(),
    });
    const second = createEvidenceBundle({
      bundleId: "bundle-order",
      createdAt: "2026-12-26T12:01:00.000Z",
      provenance,
      graph: fixture(true),
    });
    expect(serializeEvidenceBundle(first)).toBe(serializeEvidenceBundle(second));
  });

  it("round-trips through versioned JSON import and export", () => {
    const bundle = createEvidenceBundle({
      bundleId: "bundle-roundtrip",
      createdAt: "2026-12-26T12:01:00.000Z",
      provenance,
      graph: fixture(),
    });
    const restored = deserializeEvidenceBundle(serializeEvidenceBundle(bundle));
    expect(restored).toEqual(bundle);
  });

  it("rejects malformed, unsupported, or invalid bundle data", () => {
    expect(() => deserializeEvidenceBundle("not-json")).toThrow("valid JSON");
    expect(validateEvidenceBundle({})).toMatchObject({
      valid: false,
    });
    const bundle = createEvidenceBundle({
      bundleId: "bundle-invalid",
      createdAt: "2026-12-26T12:01:00.000Z",
      provenance,
      graph: fixture(),
    });
    const invalid = {
      ...bundle,
      schemaVersion: "9.0.0",
    };
    expect(validateEvidenceBundle(invalid).errors).toContain("Unsupported schema version");
  });

  it("requires complete provenance and valid timestamps", () => {
    expect(() => createEvidenceBundle({
      bundleId: "bad-provenance",
      createdAt: "not-a-date",
      provenance,
      graph: fixture(),
    })).toThrow("valid timestamp");
    expect(() => createEvidenceBundle({
      bundleId: "bad-source",
      createdAt: "2026-12-26T12:01:00.000Z",
      provenance: { ...provenance, adapterId: "" },
      graph: fixture(),
    })).toThrow("provenance fields");
  });
});
