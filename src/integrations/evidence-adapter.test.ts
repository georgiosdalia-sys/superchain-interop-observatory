import { describe, expect, it } from "vitest";

import type { BlockNode } from "../domain/types.js";
import {
  createEvidenceBundle,
  type SioEvidenceBundle,
} from "../standard/evidence-bundle.js";
import {
  EvidenceAdapterRegistry,
  type EvidenceSourceAdapter,
} from "./evidence-adapter.js";

function bundle(adapterId: string, adapterVersion: string): SioEvidenceBundle {
  const block: BlockNode = {
    chainId: "10",
    blockNumber: 1n,
    blockHash: `0x${"a".repeat(64)}`,
    parentHash: `0x${"0".repeat(64)}`,
    timestamp: 1,
  };
  return createEvidenceBundle({
    bundleId: "bundle-" + adapterId,
    createdAt: "2026-12-26T12:00:00.000Z",
    provenance: {
      adapterId,
      adapterVersion,
      collectedAt: "2026-12-26T12:00:00.000Z",
      sourceId: "test-source",
    },
    graph: { blocks: [block], dependencies: [] },
  });
}
function adapter(id: string, version: string, output?: SioEvidenceBundle): EvidenceSourceAdapter {
  return {
    id,
    version,
    capabilities: ["READ_BLOCKS", "READ_DEPENDENCIES"],
    collect: async request => {
      expect(request.chainIds).toEqual(["10", "20"]);
      return output ?? bundle(id, version);
    },
  };
}

describe("read-only evidence adapter registry", () => {
  it("registers adapters and collects validated bundles with normalized requests", async () => {
    const registry = new EvidenceAdapterRegistry();
    registry.register(adapter("provider-b", "1.0.0"));
    registry.register(adapter("provider-a", "2.0.0"));

    expect(registry.list().map(item => item.id)).toEqual(["provider-a", "provider-b"]);
    const result = await registry.collect("provider-a", {
      requestId: "request-001",
      chainIds: ["20", "10", "10"],
      fromBlock: "1",
      toBlock: "100",
    });
    expect(result.bundle.provenance.adapterId).toBe("provider-a");
    expect(result.requestId).toBe("request-001");
  });

  it("rejects duplicate adapters and unknown adapter IDs", async () => {
    const registry = new EvidenceAdapterRegistry();
    registry.register(adapter("same", "1.0.0"));
    expect(() => registry.register(adapter("same", "2.0.0"))).toThrow("unique");
    await expect(registry.collect("missing", {
      requestId: "request",
      chainIds: ["10"],
    })).rejects.toThrow("not found");
  });

  it("rejects invalid ranges and mismatched bundle provenance", async () => {
    const registry = new EvidenceAdapterRegistry();
    registry.register(adapter("source-a", "1.0.0", bundle("different-source", "1.0.0")));
    await expect(registry.collect("source-a", {
      requestId: "request",
      chainIds: ["10"],
      fromBlock: "101",
      toBlock: "10",
    })).rejects.toThrow("must not exceed");
    await expect(registry.collect("source-a", {
      requestId: "request",
      chainIds: ["20", "10"],
    })).rejects.toThrow("provenance");
  });

  it("requires non-empty read capabilities and valid chain selections", async () => {
    const registry = new EvidenceAdapterRegistry();
    expect(() => registry.register({
      id: "empty",
      version: "1",
      capabilities: [],
      collect: async () => bundle("empty", "1"),
    })).toThrow("read capability");
    registry.register(adapter("source", "1.0.0"));
    await expect(registry.collect("source", {
      requestId: "request",
      chainIds: [],
    })).rejects.toThrow("chain ID");
  });
});
