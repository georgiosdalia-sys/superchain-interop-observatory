import { describe, expect, it } from "vitest";
import type { RpcLog } from "../evidence/rpc-client.js";
import {
  CROSS_L2_INBOX_ADDRESS,
  EXECUTING_MESSAGE_SIGNATURE,
  decodeExecutingMessage,
  keccak256,
  messagePayloadFromLog,
  verifyInitiatingMessage,
} from "./message-evidence.js";

const zeroWord = "0".repeat(64);
const addressWord = "0".repeat(24) + "11".repeat(20);
const word = (value: bigint) => value.toString(16).padStart(64, "0");
const eventTopic = keccak256(new TextEncoder().encode(EXECUTING_MESSAGE_SIGNATURE));

function log(overrides: Partial<RpcLog> = {}): RpcLog {
  return {
    address: CROSS_L2_INBOX_ADDRESS,
    topics: [eventTopic, "0x" + "ab".repeat(32)],
    data: "0x" + addressWord + word(100n) + word(7n) + word(1000n) + word(10n),
    blockNumber: "0x65",
    blockHash: "0x" + "cd".repeat(32),
    transactionHash: "0x" + "ef".repeat(32),
    logIndex: "0x2",
    ...overrides,
  };
}

describe("OP Stack message evidence primitives", () => {
  it("uses Ethereum Keccak-256 rather than NIST SHA3-256", () => {
    expect(keccak256(new Uint8Array())).toBe(
      "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470",
    );
    expect(keccak256(new TextEncoder().encode("abc"))).toBe(
      "0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45",
    );
  });

  it("serializes the message payload as topics followed by data", () => {
    const source = log({
      topics: ["0x" + "01".repeat(32), "0x" + "02".repeat(32)],
      data: "0xaabb",
    });
    const payload = messagePayloadFromLog(source);
    expect(payload.length).toBe(66);
    expect(Array.from(payload.slice(0, 2))).toEqual([1, 1]);
    expect(Array.from(payload.slice(32, 34))).toEqual([2, 2]);
    expect(Array.from(payload.slice(64))).toEqual([0xaa, 0xbb]);
  });

  it("decodes the CrossL2Inbox ExecutingMessage Identifier", () => {
    expect(decodeExecutingMessage(log())).toMatchObject({
      messageHash: "0x" + "ab".repeat(32),
      identifier: {
        origin: "0x" + "11".repeat(20),
        blockNumber: 100n,
        logIndex: 7n,
        timestamp: 1000n,
        chainId: 10n,
      },
      destinationBlockNumber: 101n,
      logIndex: 2,
    });
  });

  it("rejects logs from another address, event, or malformed ABI data", () => {
    expect(() => decodeExecutingMessage(log({ address: "0x" + "22".repeat(20) })))
      .toThrow("CrossL2Inbox");
    expect(() => decodeExecutingMessage(log({ topics: ["0x" + zeroWord, "0x" + "ab".repeat(32)] })))
      .toThrow("not an ExecutingMessage");
    expect(() => decodeExecutingMessage(log({ data: "0x1234" })))
      .toThrow("five ABI words");
  });

  it("confirms only an exact source Identifier and payload hash match", () => {
    const source = log({
      address: "0x" + "11".repeat(20),
      topics: ["0x" + "33".repeat(32)],
      data: "0xaabb",
      blockNumber: "0x64",
      logIndex: "0x7",
    });
    const decoded = decodeExecutingMessage(log());
    const hash = keccak256(messagePayloadFromLog(source));
    expect(verifyInitiatingMessage(source, decoded.identifier, hash, 1000n, 1001n))
      .toEqual({ matches: true, reasons: [] });
    expect(verifyInitiatingMessage(source, decoded.identifier, "0x" + "00".repeat(32), 1000n, 1001n).reasons)
      .toContain("PAYLOAD_HASH_MISMATCH");
  });

  it("reports future and expired messages without calling them valid", () => {
    const source = log({
      address: "0x" + "11".repeat(20),
      blockNumber: "0x64",
      logIndex: "0x7",
    });
    const decoded = decodeExecutingMessage(log());
    const hash = keccak256(messagePayloadFromLog(source));
    expect(verifyInitiatingMessage(source, decoded.identifier, hash, 1000n, 999n).reasons)
      .toContain("FUTURE_SOURCE_MESSAGE");
    expect(verifyInitiatingMessage(source, decoded.identifier, hash, 1000n, 1000n + 604801n).reasons)
      .toContain("MESSAGE_EXPIRED");
  });
});
