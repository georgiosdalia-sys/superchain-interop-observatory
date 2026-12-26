import { describe, expect, it } from "vitest";

import type { RpcBlock, RpcObservation } from "../evidence/rpc-client.js";
import {
  MultiEndpointBlockObserver,
  type RpcReader,
} from "./multi-endpoint-observer.js";

const observedAt = "2026-12-26T13:30:00.000Z";
const block = (hash: string): RpcBlock => ({
  number: "0x10",
  hash: `0x${hash.repeat(64)}`,
  parentHash: `0x${"b".repeat(64)}`,
  timestamp: "0x100",
});

function reader(options: {
  chainId?: string;
  block?: RpcBlock | null;
  chainError?: Error;
  blockError?: Error;
} = {}): RpcReader {
  return {
    getChainId: async (): Promise<RpcObservation<string>> => {
      if (options.chainError) throw options.chainError;
      return {
        value: options.chainId ?? "0xa",
        endpoint: "rpc.example.test/",
        observedAt,
      };
    },
    getBlock: async (): Promise<RpcObservation<RpcBlock | null>> => {
      if (options.blockError) throw options.blockError;
      return {
        value: options.block === undefined ? block("a") : options.block,
        endpoint: "rpc.example.test/",
        observedAt,
      };
    },
  };
}

function observer(readers: Record<string, RpcReader>) {
  return new MultiEndpointBlockObserver({
    chainId: "10",
    configurationVersion: "test-config-v1",
    endpoints: [
      { id: "provider-b", url: "https://rpc-b.example.test" },
      { id: "provider-a", url: "https://rpc-a.example.test" },
    ],
  }, url => {
    const id = url.includes("rpc-a") ? "provider-a" : "provider-b";
    const selected = readers[id];
    if (!selected) throw new Error(`Missing test reader: ${id}`);
    return selected;
  });
}

describe("MultiEndpointBlockObserver", () => {
  it("reports agreement only when every configured endpoint returns the same block hash", async () => {
    const result = await observer({
      "provider-a": reader({ block: block("a") }),
      "provider-b": reader({ block: block("a") }),
    }).observeBlock(16);

    expect(result.status).toBe("AGREEMENT");
    expect(result.hashDisagreement).toBe(false);
    expect(result.observations.map(item => item.endpointId)).toEqual([
      "provider-a",
      "provider-b",
    ]);
  });

  it("preserves conflicting hashes and never chooses a canonical endpoint", async () => {
    const result = await observer({
      "provider-a": reader({ block: block("a") }),
      "provider-b": reader({ block: block("c") }),
    }).observeBlock(16);

    expect(result.status).toBe("DISAGREEMENT");
    expect(result.hashDisagreement).toBe(true);
    expect(result.observations.map(item =>
      item.status === "OBSERVED" ? item.block.hash : null,
    )).toEqual([block("a").hash, block("c").hash]);
  });

  it("reports partial availability without discarding successful observations", async () => {
    const result = await observer({
      "provider-a": reader({ block: block("a") }),
      "provider-b": reader({ blockError: new Error("timeout") }),
    }).observeBlock(16);

    expect(result.status).toBe("PARTIAL");
    expect(result.observations.map(item => item.status)).toEqual([
      "OBSERVED",
      "ERROR",
    ]);
  });

  it("marks chain identity mismatch and does not request block data from that endpoint", async () => {
    let blockRequests = 0;
    const mismatched: RpcReader = {
      getChainId: async () => ({
        value: "0xb",
        endpoint: "rpc-b.example.test/",
        observedAt,
      }),
      getBlock: async () => {
        blockRequests += 1;
        return { value: block("b"), endpoint: "rpc-b.example.test/", observedAt };
      },
    };
    const result = await observer({
      "provider-a": reader({ block: block("a") }),
      "provider-b": mismatched,
    }).observeBlock(16);

    expect(result.status).toBe("PARTIAL");
    expect(result.observations[1]).toMatchObject({
      endpointId: "provider-b",
      status: "ERROR",
      errorCode: "CHAIN_ID_MISMATCH",
    });
    expect(blockRequests).toBe(0);
  });

  it("preserves a missing block response and reports total unavailability", async () => {
    const result = await observer({
      "provider-a": reader({ block: null }),
      "provider-b": reader({ blockError: new Error("offline") }),
    }).observeBlock(16);

    expect(result.status).toBe("UNAVAILABLE");
    expect(result.observations.map(item => item.status)).toEqual([
      "MISSING_BLOCK",
      "ERROR",
    ]);
  });

  it("rejects duplicate endpoint IDs", () => {
    expect(() => new MultiEndpointBlockObserver({
      chainId: "10",
      configurationVersion: "v1",
      endpoints: [
        { id: "same", url: "https://a.example.test" },
        { id: "same", url: "https://b.example.test" },
      ],
    })).toThrow("unique");
  });
});


  it("rejects a response for a different block height", async () => {
    const wrongHeight = { ...block("a"), number: "0x11" as const };
    const result = await observer({
      "provider-a": reader({ block: wrongHeight }),
      "provider-b": reader({ block: block("a") }),
    }).observeBlock(16);

    expect(result.status).toBe("PARTIAL");
    expect(result.observations[0]).toMatchObject({
      endpointId: "provider-a",
      status: "ERROR",
      errorCode: "BLOCK_MISMATCH",
    });
  });

  it("rejects non-HTTP endpoints and embedded URL credentials", () => {
    const base = {
      chainId: "10",
      configurationVersion: "v1",
      endpoints: [{ id: "provider", url: "https://rpc.example.test" }],
    };
    expect(() => new MultiEndpointBlockObserver({
      ...base,
      endpoints: [{ id: "provider", url: "ws://rpc.example.test" }],
    })).toThrow("HTTP(S)");
    expect(() => new MultiEndpointBlockObserver({
      ...base,
      endpoints: [{ id: "provider", url: "https://user:secret@rpc.example.test" }],
    })).toThrow("credentials");
  });

  it("rejects malformed chain identifiers", () => {
    expect(() => new MultiEndpointBlockObserver({
      chainId: "not-a-chain-id",
      configurationVersion: "v1",
      endpoints: [{ id: "provider", url: "https://rpc.example.test" }],
    })).toThrow("chainId");
  });


  it("keeps hash disagreement visible when another endpoint is unavailable", async () => {
    const result = await observer({
      "provider-a": reader({ block: block("a") }),
      "provider-b": reader({ block: block("c") }),
    }).observeBlock(16);
    const partial = await observer({
      "provider-a": reader({ block: block("a") }),
      "provider-b": reader({ blockError: new Error("timeout") }),
    }).observeBlock(16);
    expect(result.status).toBe("DISAGREEMENT");
    expect(partial.status).toBe("PARTIAL");
    expect(partial.hashDisagreement).toBe(false);
  });

  it("retains a disagreement among successful providers alongside a third failed provider", async () => {
    const coordinator = new MultiEndpointBlockObserver({
      chainId: "10",
      configurationVersion: "v1",
      endpoints: [
        { id: "provider-a", url: "https://rpc-a.example.test" },
        { id: "provider-b", url: "https://rpc-b.example.test" },
        { id: "provider-c", url: "https://rpc-c.example.test" },
      ],
    }, url => {
      if (url.includes("rpc-a")) return reader({ block: block("a") });
      if (url.includes("rpc-b")) return reader({ block: block("c") });
      return reader({ blockError: new Error("offline") });
    });
    const result = await coordinator.observeBlock(16);
    expect(result.status).toBe("PARTIAL");
    expect(result.hashDisagreement).toBe(true);
    expect(result.observations.map(item => item.status)).toEqual([
      "OBSERVED",
      "OBSERVED",
      "ERROR",
    ]);
  });
