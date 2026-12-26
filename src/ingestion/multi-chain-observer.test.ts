import { describe, expect, it } from "vitest";

import type { RpcReader } from "./multi-endpoint-observer.js";
import { MultiChainObservationCoordinator } from "./multi-chain-observer.js";

const observedAt = "2026-12-26T13:40:00.000Z";
const block = (hash: string) => ({
  number: "0x10" as const,
  hash: `0x${hash.repeat(64)}` as `0x${string}`,
  parentHash: `0x${"b".repeat(64)}` as `0x${string}`,
  timestamp: "0x100" as const,
});
function reader(chainId: string, hash: string): RpcReader {
  return {
    getChainId: async () => ({
      value: chainId,
      endpoint: "rpc.example.test/",
      observedAt,
    }),
    getBlock: async () => ({
      value: block(hash),
      endpoint: "rpc.example.test/",
      observedAt,
    }),
  };
}

describe("MultiChainObservationCoordinator", () => {
  it("observes configured chains independently and returns deterministic chain ordering", async () => {
    const coordinator = new MultiChainObservationCoordinator([
      {
        chainId: "20",
        configurationVersion: "v2",
        endpoints: [{ id: "op-b", url: "https://op-b.example.test" }],
      },
      {
        chainId: "10",
        configurationVersion: "v1",
        endpoints: [{ id: "op-a", url: "https://op-a.example.test" }],
      },
    ], url => url.includes("op-a")
      ? reader("0xa", "a")
      : reader("0x14", "c"));

    const result = await coordinator.observeBlock(16);
    expect(result.requestedBlock).toBe(16);
    expect(result.chains.map(chain => chain.chainId)).toEqual(["10", "20"]);
    expect(result.chains.map(chain => chain.status)).toEqual([
      "AGREEMENT",
      "AGREEMENT",
    ]);
  });

  it("rejects duplicate chain IDs even when represented in different bases", () => {
    expect(() => new MultiChainObservationCoordinator([
      {
        chainId: "10",
        configurationVersion: "v1",
        endpoints: [{ id: "a", url: "https://a.example.test" }],
      },
      {
        chainId: "0xa",
        configurationVersion: "v2",
        endpoints: [{ id: "b", url: "https://b.example.test" }],
      },
    ])).toThrow("Chain IDs must be unique");
  });

  it("requires at least one configured chain", () => {
    expect(() => new MultiChainObservationCoordinator([]))
      .toThrow("At least one chain");
  });
});
