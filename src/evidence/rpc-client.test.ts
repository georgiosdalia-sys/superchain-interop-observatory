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

  it("preserves endpoint disagreement for the same block height", async () => {
    const firstBlock = {
      number: "0x10",
      hash: `0x${"a".repeat(64)}`,
      parentHash: `0x${"b".repeat(64)}`,
      timestamp: "0x100",
    };
    const secondBlock = { ...firstBlock, hash: `0x${"c".repeat(64)}` };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        jsonrpc: "2.0", id: 1, result: firstBlock,
      }), { status: 200, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        jsonrpc: "2.0", id: 1, result: secondBlock,
      }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const first = await new ReadOnlyRpcClient("https://rpc-a.example.com").getBlock(16);
    const second = await new ReadOnlyRpcClient("https://rpc-b.example.com").getBlock(16);

    expect(first.value?.number).toBe(second.value?.number);
    expect(first.value?.hash).not.toBe(second.value?.hash);
    expect(first.endpoint).not.toBe(second.endpoint);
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
