import {
  ReadOnlyRpcClient,
  type RpcBlock,
  type RpcObservation,
} from "../evidence/rpc-client.js";

export interface ChainEndpointConfig {
  id: string;
  url: string;
}

export interface ChainObservationConfig {
  chainId: string;
  configurationVersion: string;
  endpoints: readonly ChainEndpointConfig[];
}

export interface RpcReader {
  getChainId(): Promise<RpcObservation<string>>;
  getBlock(block: string | number): Promise<RpcObservation<RpcBlock | null>>;
}

export type EndpointObservation =
  | {
      endpointId: string;
      endpoint: string;
      status: "OBSERVED";
      observedAt: string;
      block: RpcBlock;
    }
  | {
      endpointId: string;
      endpoint: string;
      status: "MISSING_BLOCK";
      observedAt: string;
    }
  | {
      endpointId: string;
      endpoint: string;
      status: "ERROR";
      observedAt: string;
      errorCode: "CHAIN_ID_MISMATCH" | "BLOCK_MISMATCH" | "RPC_ERROR";
      error: string;
    };

export type AggregateObservationStatus =
  | "AGREEMENT"
  | "DISAGREEMENT"
  | "PARTIAL"
  | "UNAVAILABLE";

export interface MultiEndpointBlockObservation {
  chainId: string;
  configurationVersion: string;
  requestedBlock: string | number;
  status: AggregateObservationStatus;
  hashDisagreement: boolean;
  observations: EndpointObservation[];
}

function normalizeChainId(value: string): string {
  try {
    return BigInt(value).toString(10);
  } catch {
    return value.toLowerCase();
  }
}

function validateEndpointUrl(url: string): void {
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only HTTP(S) endpoints are supported");
  }
  if (parsed.username || parsed.password) {
    throw new Error("RPC endpoint URLs must not embed credentials");
  }
}

function endpointIdentity(url: string): string {
  const parsed = new URL(url);
  return parsed.protocol + "//" + parsed.host + parsed.pathname;
}

function requestedBlockNumber(block: string | number): bigint | null {
  if (typeof block === "number") {
    if (!Number.isSafeInteger(block) || block < 0) {
      throw new Error("Block number must be a non-negative safe integer");
    }
    return BigInt(block);
  }
  if (/^0x[0-9a-f]+$/i.test(block)) return BigInt(block);
  if (/^[0-9]+$/.test(block)) return BigInt(block);
  return null;
}

export class MultiEndpointBlockObserver {
  private readonly config: ChainObservationConfig;
  private readonly clients: readonly {
    endpoint: ChainEndpointConfig;
    client: RpcReader;
  }[];

  constructor(
    config: ChainObservationConfig,
    createClient: (url: string) => RpcReader = url => new ReadOnlyRpcClient(url),
  ) {
    if (!config.chainId.trim()) throw new Error("chainId is required");
    try {
      if (BigInt(config.chainId) < 0n) throw new Error();
    } catch {
      throw new Error("chainId must be a non-negative decimal or hexadecimal integer");
    }
    if (!config.configurationVersion.trim()) {
      throw new Error("configurationVersion is required");
    }
    if (config.endpoints.length === 0) {
      throw new Error("At least one RPC endpoint is required");
    }

    const ids = config.endpoints.map(endpoint => endpoint.id);
    if (ids.some(id => !id.trim()) || new Set(ids).size !== ids.length) {
      throw new Error("Endpoint IDs must be non-empty and unique");
    }

    for (const endpoint of config.endpoints) validateEndpointUrl(endpoint.url);

    this.config = {
      ...config,
      endpoints: [...config.endpoints].sort((a, b) => a.id.localeCompare(b.id)),
    };
    this.clients = this.config.endpoints.map(endpoint => ({
      endpoint,
      client: createClient(endpoint.url),
    }));
  }

  async observeBlock(
    requestedBlock: string | number,
  ): Promise<MultiEndpointBlockObservation> {
    const observations = await Promise.all(this.clients.map(async ({ endpoint, client }) => {
      const identity = endpointIdentity(endpoint.url);
      try {
        const chain = await client.getChainId();
        if (normalizeChainId(chain.value) !== normalizeChainId(this.config.chainId)) {
          return {
            endpointId: endpoint.id,
            endpoint: chain.endpoint || identity,
            status: "ERROR" as const,
            observedAt: chain.observedAt,
            errorCode: "CHAIN_ID_MISMATCH" as const,
            error: `Expected chain ${this.config.chainId}, received ${chain.value}`,
          };
        }

        const block = await client.getBlock(requestedBlock);
        if (block.value === null) {
          return {
            endpointId: endpoint.id,
            endpoint: block.endpoint || identity,
            status: "MISSING_BLOCK" as const,
            observedAt: block.observedAt,
          };
        }

        const expectedNumber = requestedBlockNumber(requestedBlock);
        if (expectedNumber !== null && BigInt(block.value.number) !== expectedNumber) {
          return {
            endpointId: endpoint.id,
            endpoint: block.endpoint || identity,
            status: "ERROR" as const,
            observedAt: block.observedAt,
            errorCode: "BLOCK_MISMATCH" as const,
            error: "Requested block " + expectedNumber + ", received " + block.value.number,
          };
        }

        return {
          endpointId: endpoint.id,
          endpoint: block.endpoint || identity,
          status: "OBSERVED" as const,
          observedAt: block.observedAt,
          block: block.value,
        };
      } catch (error) {
        return {
          endpointId: endpoint.id,
          endpoint: identity,
          status: "ERROR" as const,
          observedAt: new Date().toISOString(),
          errorCode: "RPC_ERROR" as const,
          error: error instanceof Error ? error.message : "Unknown RPC error",
        };
      }
    }));

    const successful = observations.filter(
      (item): item is Extract<EndpointObservation, { status: "OBSERVED" }> =>
        item.status === "OBSERVED",
    );
    const distinctHashes = new Set(
      successful.map(item => item.block.hash.toLowerCase()),
    );
    const hashDisagreement = distinctHashes.size > 1;
    const hasUnavailableEndpoint = successful.length !== observations.length;

    let status: AggregateObservationStatus;
    if (successful.length === 0) status = "UNAVAILABLE";
    else if (hasUnavailableEndpoint) status = "PARTIAL";
    else if (hashDisagreement) status = "DISAGREEMENT";
    else status = "AGREEMENT";

    return {
      chainId: this.config.chainId,
      configurationVersion: this.config.configurationVersion,
      requestedBlock,
      status,
      hashDisagreement,
      observations: [...observations].sort((a, b) =>
        a.endpointId.localeCompare(b.endpointId),
      ),
    };
  }
}
