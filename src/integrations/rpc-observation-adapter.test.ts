import { describe, expect, it } from "vitest";

import type { RpcReader } from "../ingestion/multi-endpoint-observer.js";
import { EvidenceAdapterRegistry } from "./evidence-adapter.js";
import { RpcObservationEvidenceAdapter } from "./rpc-observation-adapter.js";

const observedAt = "2026-12-26T14:00:00.000Z";
const blockHash: `0x${string}` = `0x${"a".repeat(64)}`;
const parentHash: `0x${string}` = `0x${"b".repeat(64)}`;

function client(
  endpoint: string,
  behavior: "OBSERVED" | "MISSING" | "WRONG_CHAIN" | "WRONG_BLOCK" = "OBSERVED",
): RpcReader {
  return {
    getChainId: async () => ({
      value: behavior === "WRONG_CHAIN" ? "0xb" : "0xa",
      endpoint,
      observedAt,
    }),
    getBlock: async requested => ({
      value: behavior === "MISSING" ? null : {
        number: (behavior === "WRONG_BLOCK"
          ? "0x999"
          : "0x" + BigInt(requested).toString(16)) as `0x${string}`,
        hash: blockHash,
        parentHash,
        timestamp: "0x64" as `0x${string}`,
      },
      endpoint,
      observedAt,
    }),
  };
}

function adapter() {
  return new RpcObservationEvidenceAdapter(
    "rpc-adapter",
    "1.0.0",
    {
      chainId: "10",
      configurationVersion: "config-v1",
      endpoints: [
        { id: "provider-a", url: "https://rpc-a.example.test/path?key=secret" },
        { id: "provider-b", url: "https://rpc-b.example.test/path" },
      ],
    },
    url => url.includes("rpc-a")
      ? client("https://rpc-a.example.test/path?key=secret")
      : client("https://rpc-b.example.test/path"),
  );
}

describe("RPC evidence source adapter", () => {
  it("collects block observations and preserves endpoint-level provenance", async () => {
    const registry = new EvidenceAdapterRegistry();
    registry.register(adapter());
    const result = await registry.collect("rpc-adapter", {
      requestId: "rpc-range-1",
      chainIds: ["10"],
      fromBlock: "100",
      toBlock: "101",
    });

    expect(result.bundle.graph.blocks).toHaveLength(2);
    expect(result.bundle.observations).toHaveLength(4);
    expect(result.bundle.observations[0]).toMatchObject({
      endpointId: "provider-a",
      endpointIdentity: "https://rpc-a.example.test/path",
      requestedBlock: "100",
      status: "OBSERVED",
      block: { blockNumber: "100", timestamp: 100 },
    });
    expect(JSON.stringify(result.bundle)).not.toContain("secret");
  });

  it("preserves missing-block and chain mismatch observations without promoting them", async () => {
    const mixed = new RpcObservationEvidenceAdapter(
      "rpc-mixed",
      "1.0.0",
      {
        chainId: "10",
        configurationVersion: "config-v1",
        endpoints: [
          { id: "missing", url: "https://missing.example.test" },
          { id: "wrong-chain", url: "https://wrong.example.test" },
        ],
      },
      url => url.includes("missing")
        ? client("https://missing.example.test", "MISSING")
        : client("https://wrong.example.test", "WRONG_CHAIN"),
    );
    const result = await mixed.collect({
      requestId: "partial",
      chainIds: ["10"],
      fromBlock: "1",
      toBlock: "1",
    });
    expect(result.observations.map(item => item.status)).toEqual([
      "MISSING_BLOCK",
      "ERROR",
    ]);
    expect(result.observations[1]?.errorCode).toBe("CHAIN_ID_MISMATCH");
    expect(result.graph.blocks).toEqual([]);
  });

  it("preserves block-height mismatch as an explicit RPC error", async () => {
    const wrongBlock = new RpcObservationEvidenceAdapter(
      "rpc-height",
      "1.0.0",
      {
        chainId: "10",
        configurationVersion: "v1",
        endpoints: [{ id: "provider", url: "https://rpc.example.test" }],
      },
      () => client("https://rpc.example.test", "WRONG_BLOCK"),
    );
    const result = await wrongBlock.collect({
      requestId: "height-mismatch",
      chainIds: ["10"],
      fromBlock: "1",
      toBlock: "1",
    });
    expect(result.observations[0]?.status).toBe("ERROR");
    expect(result.observations[0]?.errorCode).toBe("BLOCK_MISMATCH");
  });

  it("rejects cross-chain and oversized requests", async () => {
    const source = adapter();
    await expect(source.collect({
      requestId: "wrong-chain",
      chainIds: ["20"],
      fromBlock: "1",
      toBlock: "1",
    })).rejects.toThrow("configured chain");
    await expect(source.collect({
      requestId: "too-large",
      chainIds: ["10"],
      fromBlock: "1",
      toBlock: "101",
    })).rejects.toThrow("limited to 100");
  });
});


  it("rejects a reversed block range even when called outside the registry", async () => {
    await expect(adapter().collect({
      requestId: "reversed",
      chainIds: ["10"],
      fromBlock: "10",
      toBlock: "1",
    })).rejects.toThrow("must not exceed");
  });
