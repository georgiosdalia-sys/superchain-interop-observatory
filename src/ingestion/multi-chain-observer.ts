import {
  MultiEndpointBlockObserver,
  type ChainObservationConfig,
  type MultiEndpointBlockObservation,
  type RpcReader,
} from "./multi-endpoint-observer.js";

export interface MultiChainObservationResult {
  requestedBlock: string | number;
  chains: MultiEndpointBlockObservation[];
}

function compareChainIds(a: string, b: string): number {
  try {
    const left = BigInt(a);
    const right = BigInt(b);
    return left < right ? -1 : left > right ? 1 : a.localeCompare(b);
  } catch {
    return a.localeCompare(b);
  }
}

/**
 * Coordinates independent read-only observations across configured chains.
 * Each chain retains its own endpoint classification; no result from one
 * chain is used to select or override another chain's observations.
 */
export class MultiChainObservationCoordinator {
  private readonly observers: readonly MultiEndpointBlockObserver[];

  constructor(
    configs: readonly ChainObservationConfig[],
    createClient?: (url: string) => RpcReader,
  ) {
    if (configs.length === 0) {
      throw new Error("At least one chain configuration is required");
    }
    const normalizedIds = configs.map(config => {
      try {
        return BigInt(config.chainId).toString(10);
      } catch {
        return config.chainId.toLowerCase();
      }
    });
    if (new Set(normalizedIds).size !== normalizedIds.length) {
      throw new Error("Chain IDs must be unique");
    }
    this.observers = [...configs]
      .sort((a, b) => compareChainIds(a.chainId, b.chainId))
      .map(config => new MultiEndpointBlockObserver(config, createClient));
  }

  async observeBlock(
    requestedBlock: string | number,
  ): Promise<MultiChainObservationResult> {
    const chains = await Promise.all(
      this.observers.map(observer => observer.observeBlock(requestedBlock)),
    );
    return {
      requestedBlock,
      chains: [...chains].sort((a, b) => compareChainIds(a.chainId, b.chainId)),
    };
  }
}
