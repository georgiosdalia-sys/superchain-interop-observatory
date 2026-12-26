import { ReadOnlyRpcClient, type RpcLog } from "../evidence/rpc-client.js";
import {
  type ExecutingMessageObservation,
  verifyInitiatingMessage,
} from "./message-evidence.js";

export interface SourceMessageChainConfig {
  chainId: string;
  configurationVersion: string;
  endpoints: readonly { id: string; url: string }[];
}

export type SourceMessageMatch =
  | { status: "MATCHED"; endpointId: string; observedAt: string; sourceLog: RpcLog; reasons: string[] }
  | { status: "NOT_MATCHED"; endpointId: string; observedAt: string; reasons: string[] }
  | { status: "ERROR"; endpointId: string; observedAt: string; error: string };

/**
 * Resolves the exact source log named by a destination ExecutingMessage.
 * This is provider-observed evidence, not a proof of canonicality or finality.
 */
export async function resolveInitiatingMessage(
  config: SourceMessageChainConfig,
  execution: ExecutingMessageObservation,
  destinationBlockTimestamp: bigint,
): Promise<SourceMessageMatch[]> {
  if (!/^\d+$/.test(config.chainId) || BigInt(config.chainId) < 0n) {
    throw new Error("source chainId must be a non-negative decimal integer");
  }
  if (!config.configurationVersion.trim()) throw new Error("configurationVersion is required");
  if (config.endpoints.length === 0 || config.endpoints.length > 10) {
    throw new Error("Between 1 and 10 source RPC endpoints are required");
  }
  const ids = config.endpoints.map(endpoint => endpoint.id);
  if (ids.some(id => !id.trim()) || new Set(ids).size !== ids.length) {
    throw new Error("Source endpoint IDs must be non-empty and unique");
  }

  return Promise.all([...config.endpoints].sort((a, b) => a.id.localeCompare(b.id)).map(async endpoint => {
    const observedAt = new Date().toISOString();
    try {
      const client = new ReadOnlyRpcClient(endpoint.url);
      const chain = await client.getChainId();
      if (BigInt(chain.value) !== BigInt(config.chainId)) {
        throw new Error("CHAIN_ID_MISMATCH: expected " + config.chainId + ", received " + chain.value);
      }
      if (execution.identifier.chainId !== BigInt(config.chainId)) {
        return {
          status: "NOT_MATCHED" as const, endpointId: endpoint.id, observedAt,
          reasons: ["IDENTIFIER_CHAIN_ID_MISMATCH"],
        };
      }
      const blockTag = "0x" + execution.identifier.blockNumber.toString(16);
      const [logs, block] = await Promise.all([
        client.getLogs({
          fromBlock: blockTag, toBlock: blockTag,
          address: execution.identifier.origin,
        }),
        client.getBlock(blockTag),
      ]);
      if (!block.value) {
        return { status: "NOT_MATCHED" as const, endpointId: endpoint.id, observedAt, reasons: ["SOURCE_BLOCK_NOT_FOUND"] };
      }
      const timestamp = BigInt(block.value.timestamp);
      const sourceLog = logs.value.find(log => BigInt(log.logIndex) === execution.identifier.logIndex);
      if (!sourceLog) {
        return { status: "NOT_MATCHED" as const, endpointId: endpoint.id, observedAt, reasons: ["SOURCE_LOG_NOT_FOUND"] };
      }
      const verification = verifyInitiatingMessage(
        sourceLog, execution.identifier, execution.messageHash, timestamp, destinationBlockTimestamp,
      );
      return verification.matches
        ? { status: "MATCHED" as const, endpointId: endpoint.id, observedAt, sourceLog, reasons: [] as string[] }
        : { status: "NOT_MATCHED" as const, endpointId: endpoint.id, observedAt, reasons: verification.reasons };
    } catch (error) {
      return {
        status: "ERROR" as const, endpointId: endpoint.id, observedAt,
        error: error instanceof Error ? error.message : "Unknown RPC error",
      };
    }
  }));
}
