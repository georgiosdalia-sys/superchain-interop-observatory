import type { RpcLog } from "../evidence/rpc-client.js";

export const CROSS_L2_INBOX_ADDRESS =
  "0x4200000000000000000000000000000000000022";
export const EXECUTING_MESSAGE_SIGNATURE =
  "ExecutingMessage(bytes32,(address,uint256,uint256,uint256,uint256))";
export const MESSAGE_EXPIRY_SECONDS = 604800n;

const MASK_64 = (1n << 64n) - 1n;
const ROTATION = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
] as const;
const ROUND_CONSTANTS = [
  0x0000000000000001n, 0x0000000000008082n,
  0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n,
  0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn,
  0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n,
  0x0000000080000001n, 0x8000000080008008n,
] as const;

function rotateLeft(value: bigint, shift: number): bigint {
  if (shift === 0) return value & MASK_64;
  const amount = BigInt(shift);
  return ((value << amount) | (value >> (64n - amount))) & MASK_64;
}

function keccakPermutation(state: bigint[]): void {
  for (const roundConstant of ROUND_CONSTANTS) {
    const columns = new Array<bigint>(5);
    for (let x = 0; x < 5; x += 1) {
      columns[x] = state[x]! ^ state[x + 5]! ^ state[x + 10]! ^
        state[x + 15]! ^ state[x + 20]!;
    }
    const delta = columns.map((_, x) =>
      columns[(x + 4) % 5]! ^ rotateLeft(columns[(x + 1) % 5]!, 1),
    );
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        const index = x + 5 * y;
        state[index] = state[index]! ^ delta[x]!;
      }
    }

    const moved = new Array<bigint>(25).fill(0n);
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        const destinationX = y;
        const destinationY = (2 * x + 3 * y) % 5;
        moved[destinationX + 5 * destinationY] =
          rotateLeft(state[x + 5 * y]!, ROTATION[x + 5 * y]!);
      }
    }
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        state[x + 5 * y] = moved[x + 5 * y]! ^
          ((~moved[(x + 1) % 5 + 5 * y]!) &
            moved[(x + 2) % 5 + 5 * y]!);
      }
    }
    state[0] = state[0]! ^ roundConstant;
  }
}

function hexToBytes(value: string, label: string): Uint8Array {
  if (!/^0x(?:[0-9a-f]{2})*$/i.test(value)) {
    throw new Error(label + " must be even-length 0x-prefixed hex");
  }
  const bytes = new Uint8Array((value.length - 2) / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(value.slice(2 + i * 2, 4 + i * 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): `0x${string}` {
  return ("0x" + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("")) as `0x${string}`;
}

/** Ethereum Keccak-256 (legacy Keccak padding, not NIST SHA3-256). */
export function keccak256(input: Uint8Array): `0x${string}` {
  const rate = 136;
  const paddedLength = Math.ceil((input.length + 1) / rate) * rate;
  const padded = new Uint8Array(paddedLength);
  padded.set(input);
  padded[input.length] = 0x01;
  padded[padded.length - 1] = padded[padded.length - 1]! | 0x80;

  const state = new Array<bigint>(25).fill(0n);
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let i = 0; i < rate; i += 1) {
      const lane = Math.floor(i / 8);
      const shift = BigInt((i % 8) * 8);
      state[lane] = state[lane]! ^ (BigInt(padded[offset + i]!) << shift);
    }
    keccakPermutation(state);
  }

  const output = new Uint8Array(32);
  for (let i = 0; i < output.length; i += 1) {
    output[i] = Number((state[Math.floor(i / 8)]! >> BigInt((i % 8) * 8)) & 0xffn);
  }
  return bytesToHex(output);
}

export function messagePayloadFromLog(log: Pick<RpcLog, "topics" | "data">): Uint8Array {
  if (log.topics.length === 0 || log.topics.length > 4) {
    throw new Error("Initiating log must contain between 1 and 4 topics");
  }
  const topics = log.topics.map((topic, index) => {
    const bytes = hexToBytes(topic, "topic " + index);
    if (bytes.length !== 32) throw new Error("Each log topic must be exactly 32 bytes");
    return bytes;
  });
  const data = hexToBytes(log.data, "log data");
  const payload = new Uint8Array(topics.length * 32 + data.length);
  let offset = 0;
  for (const topic of topics) {
    payload.set(topic, offset);
    offset += topic.length;
  }
  payload.set(data, offset);
  return payload;
}

function word(data: Uint8Array, index: number): Uint8Array {
  const start = index * 32;
  return data.slice(start, start + 32);
}

function wordBigInt(value: Uint8Array): bigint {
  return BigInt(bytesToHex(value));
}

function wordAddress(value: Uint8Array): `0x${string}` {
  if (value.slice(0, 12).some(byte => byte !== 0)) {
    throw new Error("Identifier origin is not a valid ABI address");
  }
  return bytesToHex(value.slice(12)) as `0x${string}`;
}

export interface ExecutingMessageObservation {
  messageHash: `0x${string}`;
  identifier: {
    origin: `0x${string}`;
    blockNumber: bigint;
    logIndex: bigint;
    timestamp: bigint;
    chainId: bigint;
  };
  destinationBlockNumber: bigint;
  destinationBlockHash: string;
  destinationTimestamp?: bigint;
  transactionHash: string;
  logIndex: number;
}

export function decodeExecutingMessage(log: RpcLog): ExecutingMessageObservation {
  if (log.address.toLowerCase() !== CROSS_L2_INBOX_ADDRESS) {
    throw new Error("Log was not emitted by the CrossL2Inbox predeploy");
  }
  if (log.topics.length !== 2) {
    throw new Error("ExecutingMessage must contain exactly two topics");
  }
  const topic0 = hexToBytes(log.topics[0]!, "event signature");
  const expectedTopic0 = keccak256(new TextEncoder().encode(EXECUTING_MESSAGE_SIGNATURE));
  if (bytesToHex(topic0).toLowerCase() !== expectedTopic0.toLowerCase()) {
    throw new Error("Log is not an ExecutingMessage event");
  }
  const messageHash = log.topics[1]!.toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(messageHash)) {
    throw new Error("ExecutingMessage hash must be bytes32");
  }
  const data = hexToBytes(log.data, "ExecutingMessage data");
  if (data.length !== 160) {
    throw new Error("ExecutingMessage Identifier must contain exactly five ABI words");
  }
  const blockNumber = BigInt(log.blockNumber);
  const index = BigInt(log.logIndex);
  if (!Number.isSafeInteger(Number(index))) {
    throw new Error("Destination log index exceeds safe integer bounds");
  }
  return {
    messageHash: messageHash as `0x${string}`,
    identifier: {
      origin: wordAddress(word(data, 0)),
      blockNumber: wordBigInt(word(data, 1)),
      logIndex: wordBigInt(word(data, 2)),
      timestamp: wordBigInt(word(data, 3)),
      chainId: wordBigInt(word(data, 4)),
    },
    destinationBlockNumber: blockNumber,
    destinationBlockHash: log.blockHash,
    transactionHash: log.transactionHash,
    logIndex: Number(index),
  };
}

export function verifyInitiatingMessage(
  log: RpcLog,
  identifier: ExecutingMessageObservation["identifier"],
  expectedMessageHash: string,
  sourceBlockTimestamp: bigint,
  destinationBlockTimestamp: bigint,
): { matches: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (log.address.toLowerCase() !== identifier.origin.toLowerCase()) reasons.push("ORIGIN_MISMATCH");
  if (BigInt(log.blockNumber) !== identifier.blockNumber) reasons.push("SOURCE_BLOCK_MISMATCH");
  if (BigInt(log.logIndex) !== identifier.logIndex) reasons.push("SOURCE_LOG_INDEX_MISMATCH");
  if (sourceBlockTimestamp !== identifier.timestamp) reasons.push("SOURCE_TIMESTAMP_MISMATCH");
  if (destinationBlockTimestamp < sourceBlockTimestamp) reasons.push("FUTURE_SOURCE_MESSAGE");
  if (destinationBlockTimestamp > sourceBlockTimestamp + MESSAGE_EXPIRY_SECONDS) reasons.push("MESSAGE_EXPIRED");

  const actualHash = keccak256(messagePayloadFromLog(log));
  if (actualHash.toLowerCase() !== expectedMessageHash.toLowerCase()) reasons.push("PAYLOAD_HASH_MISMATCH");
  return { matches: reasons.length === 0, reasons };
}
