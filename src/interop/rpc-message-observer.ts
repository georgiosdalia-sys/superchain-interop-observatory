import { ReadOnlyRpcClient, type RpcLog } from "../evidence/rpc-client.js";
import {
  CROSS_L2_INBOX_ADDRESS,
  EXECUTING_MESSAGE_SIGNATURE,
  decodeExecutingMessage,
  keccak256,
} from "./message-evidence.js";

export interface MessageRpcEndpoint {
  id: string;
  url: string;
}

export interface MessageChainConfig {
  chainId: string;
  configurationVersion: string;
  endpoints: readonly MessageRpcEndpoint[];
}

export type MessageEndpointStatus =
  | { endpointId: string; status: "OBSERVED"; observedAt: string; messages: ReturnType<typeof decodeExecutingMessage>[]; logs: RpcLog[] }
  | { endpointId: string; status: "ERROR"; observedAt: string; error: string };

export interface ExecutingMessageCollection {
  chainId: string;
  configurationVersion: string;
  fromBlock: string;
  toBlock: string;
  eventSignature: string;
  inboxAddress: string;
  endpoints: MessageEndpointStatus[];
}

/**
 * Collects destination-chain ExecutingMessage logs from operator-configured
 * read-only RPC endpoints. The range is intentionally bounded to 100 blocks.
 * This module observes executions only; source-message matching is a
 * separate evidence step and no dependency edge is created here.
 */
export async function collectExecutingMessageLogs(
  config: MessageChainConfig,
  fromBlock: string,
  toBlock: string,
): Promise<ExecutingMessageCollection> {
  if (!/^\d+$/.test(config.chainId) || BigInt(config.chainId) < 0n) {
    throw new Error("chainId must be a non-negative decimal integer");
  }
  if (!config.configurationVersion.trim()) {
    throw new Error("configurationVersion is required");
  }
  if (!/^\d+$/.test(fromBlock) || !/^\d+$/.test(toBlock)) {
    throw new Error("Message log block bounds must be decimal integers");
  }
  const from = BigInt(fromBlock);
  const to = BigInt(toBlock);
  if (from > to) throw new Error("fromBlock must not exceed toBlock");
  if (to - from > 99n) throw new Error("Message log range is limited to 100 blocks");
  if (config.endpoints.length === 0 || config.endpoints.length > 10) {
    throw new Error("Between 1 and 10 RPC endpoints are required");
  }
  const ids = config.endpoints.map(endpoint => endpoint.id);
  if (ids.some(id => !id.trim()) || new Set(ids).size !== ids.length) {
    throw new Error("Endpoint IDs must be non-empty and unique");
  }

  const eventTopic = keccak256(new TextEncoder().encode(EXECUTING_MESSAGE_SIGNATURE));
  const endpoints = await Promise.all([...config.endpoints]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(async (endpoint: MessageRpcEndpoint): Promise<MessageEndpointStatus> => {
      const observedAt = new Date().toISOString();
      try {
        const client = new ReadOnlyRpcClient(endpoint.url);
        const chain = await client.getChainId();
        if (BigInt(chain.value) !== BigInt(config.chainId)) {
          throw new Error("CHAIN_ID_MISMATCH: expected " + config.chainId + ", received " + chain.value);
        }
        const result = await client.getLogs({
          fromBlock: "0x" + from.toString(16),
          toBlock: "0x" + to.toString(16),
          address: CROSS_L2_INBOX_ADDRESS,
          topics: [eventTopic],
        });
        const messages = result.value.map(log => decodeExecutingMessage(log));
        return {
          endpointId: endpoint.id,
          status: "OBSERVED",
          observedAt: result.observedAt,
          messages,
          logs: result.value,
        };
      } catch (error) {
        return {
          endpointId: endpoint.id,
          status: "ERROR",
          observedAt,
          error: error instanceof Error ? error.message : "Unknown RPC error",
        };
      }
    }));

  return {
    chainId: config.chainId,
    configurationVersion: config.configurationVersion,
    fromBlock: from.toString(),
    toBlock: to.toString(),
    eventSignature: EXECUTING_MESSAGE_SIGNATURE,
    inboxAddress: CROSS_L2_INBOX_ADDRESS,
    endpoints,
  };
}
