import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ReadOnlyRpcClient,
  RpcClientError,
} from "./rpc-client.js";

const mockFetch = (body: unknown, status = 200) => {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ReadOnlyRpcClient", () => {
  it("retrieves and records the chain ID", async () => {
    mockFetch({ jsonrpc: "2.0", id: 1, result: "0xa" });

    const client = new ReadOnlyRpcClient("https://rpc.example.com");
    const result = await client.getChainId();

    expect(result.value).toBe("0xa");
    expect(result.endpoint).toBe("rpc.example.com/");
    expect(result.observedAt).toBeTruthy();
  });

  it("retrieves a block by number", async () => {
    const block = {
      number: "0x10",
      hash: "0xabc",
      parentHash: "0xdef",
      timestamp: "0x100",
    };

    mockFetch({ jsonrpc: "2.0", id: 1, result: block });

    const client = new ReadOnlyRpcClient("https://rpc.example.com");
    const result = await client.getBlock(16);

    expect(result.value).toEqual(block);
  });

  it("retrieves logs", async () => {
    const logs = [{
      address: "0x123",
      topics: ["0xabc"],
      data: "0x",
      blockNumber: "0x10",
      blockHash: "0xdef",
      transactionHash: "0x456",
      logIndex: "0x0",
    }];

    mockFetch({ jsonrpc: "2.0", id: 1, result: logs });

    const client = new ReadOnlyRpcClient("https://rpc.example.com");
    const result = await client.getLogs({
      fromBlock: "0x10",
      toBlock: "0x10",
    });

    expect(result.value).toEqual(logs);
  });

  it("rejects RPC errors", async () => {
    mockFetch({
      jsonrpc: "2.0",
      id: 1,
      error: { message: "Unknown chain" },
    });

    const client = new ReadOnlyRpcClient("https://rpc.example.com");

    await expect(client.getChainId()).rejects.toThrow("Unknown chain");
  });

  it("rejects unsupported URL protocols", () => {
    expect(
      () => new ReadOnlyRpcClient("ftp://rpc.example.com"),
    ).toThrow(RpcClientError);
  });
});
