import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CROSS_L2_INBOX_ADDRESS,
  EXECUTING_MESSAGE_SIGNATURE,
  keccak256,
} from "./message-evidence.js";
import { collectExecutingMessageLogs } from "./rpc-message-observer.js";

afterEach(() => vi.unstubAllGlobals());

describe("read-only ExecutingMessage RPC observer", () => {
  it("queries only the configured inbox and event over a bounded range", async () => {
    const eventTopic = keccak256(new TextEncoder().encode(EXECUTING_MESSAGE_SIGNATURE));
    const calls: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const request = JSON.parse(String(init.body)) as { method: string; params: unknown[] };
      calls.push(request);
      const result = request.method === "eth_chainId" ? "0xa" : [];
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    }));

    const result = await collectExecutingMessageLogs({
      chainId: "10",
      configurationVersion: "op-mainnet-test-v1",
      endpoints: [{ id: "provider-a", url: "https://rpc.example.test" }],
    }, "100", "120");

    expect(result.endpoints[0]).toMatchObject({ endpointId: "provider-a", status: "OBSERVED", messages: [] });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({
      method: "eth_getLogs",
      params: [{
        fromBlock: "0x64",
        toBlock: "0x78",
        address: CROSS_L2_INBOX_ADDRESS,
        topics: [eventTopic],
      }],
    });
  });

  it("retains wrong-chain endpoints as errors rather than treating them as empty", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      jsonrpc: "2.0", id: 1, result: "0x2105",
    }), { status: 200, headers: { "content-type": "application/json" } })));
    const result = await collectExecutingMessageLogs({
      chainId: "10",
      configurationVersion: "v1",
      endpoints: [{ id: "wrong", url: "https://wrong.example.test" }],
    }, "1", "1");
    expect(result.endpoints[0]).toMatchObject({
      endpointId: "wrong",
      status: "ERROR",
      error: expect.stringContaining("CHAIN_ID_MISMATCH"),
    });
  });

  it("rejects unbounded or reversed collection requests", async () => {
    const config = {
      chainId: "10",
      configurationVersion: "v1",
      endpoints: [{ id: "one", url: "https://rpc.example.test" }],
    };
    await expect(collectExecutingMessageLogs(config, "1", "101"))
      .rejects.toThrow("limited to 100");
    await expect(collectExecutingMessageLogs(config, "2", "1"))
      .rejects.toThrow("must not exceed");
  });
});
