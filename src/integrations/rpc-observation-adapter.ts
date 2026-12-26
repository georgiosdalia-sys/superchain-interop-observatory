import {
  MultiEndpointBlockObserver,
  type ChainObservationConfig,
  type RpcReader,
} from "../ingestion/multi-endpoint-observer.js";
import { DependencyGraph } from "../graph/dependency-graph.js";
import {
  createEvidenceBundle,
  type SerializedEvidenceObservation,
} from "../standard/evidence-bundle.js";
import type {
  EvidenceAdapterRequest,
  EvidenceSourceAdapter,
} from "./evidence-adapter.js";

function endpointIdentity(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol + "//" + url.host + url.pathname;
  } catch {
    return "endpoint-id-only";
  }
}

function rpcHexToBigInt(value: string, label: string): bigint {
  if (!/^0x[0-9a-f]+$/i.test(value)) {
    throw new Error("RPC " + label + " must be a hexadecimal quantity");
  }
  return BigInt(value);
}

/**
 * Read-only JSON-RPC evidence adapter. It collects a bounded block range
 * from every configured endpoint and preserves each endpoint observation,
 * including missing blocks and errors, in the SIO Evidence Bundle.
 */
export class RpcObservationEvidenceAdapter implements EvidenceSourceAdapter {
  readonly id: string;
  readonly version: string;
  readonly capabilities = [
    "READ_BLOCKS",
    "READ_RPC_OBSERVATIONS",
  ] as const;

  private readonly config: ChainObservationConfig;
  private readonly observer: MultiEndpointBlockObserver;

  constructor(
    id: string,
    version: string,
    config: ChainObservationConfig,
    createClient?: (url: string) => RpcReader,
  ) {
    if (!id.trim() || !version.trim()) {
      throw new Error("Adapter ID and version are required");
    }
    this.id = id;
    this.version = version;
    this.config = config;
    this.observer = createClient
      ? new MultiEndpointBlockObserver(config, createClient)
      : new MultiEndpointBlockObserver(config);
  }

  async collect(request: EvidenceAdapterRequest) {
    if (request.chainIds.length !== 1 ||
        request.chainIds[0] !== this.config.chainId) {
      throw new Error("RPC adapter request must target its configured chain only");
    }
    if (request.fromBlock === undefined || request.toBlock === undefined) {
      throw new Error("RPC adapter requires fromBlock and toBlock");
    }
    const from = BigInt(request.fromBlock);
    const to = BigInt(request.toBlock);
    if (from > to) {
      throw new Error("fromBlock must not exceed toBlock");
    }
    if (to - from > 99n) {
      throw new Error("RPC adapter block range is limited to 100 blocks");
    }

    const graph = new DependencyGraph();
    const observations: SerializedEvidenceObservation[] = [];
    for (let height = from; height <= to; height += 1n) {
      const requestedBlock = height.toString();
      const result = await this.observer.observeBlock(requestedBlock);
      for (const item of result.observations) {
        if (item.status === "OBSERVED") {
          const blockNumber = rpcHexToBigInt(item.block.number, "block number");
          const timestamp = Number(rpcHexToBigInt(item.block.timestamp, "timestamp"));
          if (!Number.isSafeInteger(timestamp)) {
            throw new Error("RPC timestamp exceeds safe integer bounds");
          }
          const block = {
            chainId: result.chainId,
            blockNumber,
            blockHash: item.block.hash,
            parentHash: item.block.parentHash,
            timestamp,
          };
          graph.addBlock(block);
          observations.push({
            endpointId: item.endpointId,
            endpointIdentity: endpointIdentity(item.endpoint),
            requestedBlock,
            observedAt: item.observedAt,
            status: "OBSERVED",
            block: {
              chainId: block.chainId,
              blockNumber: block.blockNumber.toString(),
              blockHash: block.blockHash,
              parentHash: block.parentHash,
              timestamp: block.timestamp,
            },
          });
        } else if (item.status === "MISSING_BLOCK") {
          observations.push({
            endpointId: item.endpointId,
            endpointIdentity: endpointIdentity(item.endpoint),
            requestedBlock,
            observedAt: item.observedAt,
            status: "MISSING_BLOCK",
          });
        } else {
          observations.push({
            endpointId: item.endpointId,
            endpointIdentity: endpointIdentity(item.endpoint),
            requestedBlock,
            observedAt: item.observedAt,
            status: "ERROR",
            errorCode: item.errorCode,
          });
        }
      }
    }

    const createdAt = new Date().toISOString();
    return createEvidenceBundle({
      bundleId: request.requestId,
      createdAt,
      provenance: {
        adapterId: this.id,
        adapterVersion: this.version,
        collectedAt: createdAt,
        sourceId: this.config.chainId + ":" + this.config.configurationVersion,
      },
      graph: graph.snapshot(),
      observations,
      limitations: [
        "This adapter records read-only RPC block observations; it does not collect message payloads or independently verify protocol validity.",
        "Endpoint agreement does not prove provider independence, canonicality, safety, or finality.",
        "The requested block range is limited to 100 blocks per collection request.",
      ],
    });
  }
}
