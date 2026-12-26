import { afterEach, describe, expect, it, vi } from "vitest";
import type { RpcLog } from "../evidence/rpc-client.js";
import { keccak256, messagePayloadFromLog, type ExecutingMessageObservation } from "./message-evidence.js";
import { resolveInitiatingMessage } from "./source-message-resolver.js";

afterEach(() => vi.unstubAllGlobals());

describe("exact OP Stack initiating-message resolver", () => {
  it("matches source chain, origin, block, log index, timestamp and payload", async () => {
    const source: RpcLog = {
      address: "0x" + "11".repeat(20),
      topics: ["0x" + "33".repeat(32)],
      data: "0xaabb",
      blockNumber: "0x64",
      blockHash: "0x" + "44".repeat(32),
      transactionHash: "0x" + "55".repeat(32),
      logIndex: "0x7",
    };
    const execution: ExecutingMessageObservation = {
      messageHash: keccak256(messagePayloadFromLog(source)),
      identifier: {
        origin: source.address as `0x${string}`,
        blockNumber: 100n, logIndex: 7n, timestamp: 1000n, chainId: 10n,
      },
      destinationBlockNumber: 200n,
      destinationBlockHash: "0x" + "66".repeat(32),
      transactionHash: "0x" + "77".repeat(32),
      logIndex: 1,
    };
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const request = JSON.parse(String(init.body)) as { method: string };
      const result = request.method === "eth_chainId" ? "0xa"
        : request.method === "eth_getLogs" ? [source]
        : { number: "0x64", hash: "0x" + "44".repeat(32), parentHash: "0x" + "00".repeat(32), timestamp: "0x3e8" };
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    }));
    const result = await resolveInitiatingMessage({
      chainId: "10", configurationVersion: "source-v1",
      endpoints: [{ id: "source-a", url: "https://rpc.example.test" }],
    }, execution, 1001n);
    expect(result[0]).toMatchObject({ status: "MATCHED", endpointId: "source-a" });
  });

  it("refuses an Identifier that names a different source chain", async () => {
    const execution = {
      messageHash: "0x" + "00".repeat(32),
      identifier: { origin: "0x" + "11".repeat(20), blockNumber: 1n, logIndex: 0n, timestamp: 1n, chainId: 8453n },
      destinationBlockNumber: 2n, destinationBlockHash: "0x" + "22".repeat(32),
      transactionHash: "0x" + "33".repeat(32), logIndex: 0,
    } as ExecutingMessageObservation;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      jsonrpc: "2.0", id: 1, result: "0xa",
    }), { status: 200, headers: { "content-type": "application/json" } })));
    const result = await resolveInitiatingMessage({
      chainId: "10", configurationVersion: "source-v1",
      endpoints: [{ id: "source-a", url: "https://rpc.example.test" }],
    }, execution, 2n);
    expect(result[0]).toMatchObject({ status: "NOT_MATCHED", reasons: ["IDENTIFIER_CHAIN_ID_MISMATCH"] });
  });
});
