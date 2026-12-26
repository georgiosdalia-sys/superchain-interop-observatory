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

/**
 * Coordinates independent read-only observations across configured chains.
 * Each chain retains its own endpoint quorum-free classification; no result
 * from one chain is used to select or override another chain's observations.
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
    const chainIds = configs.map(config => {
      try {
        return BigInt(config.chainId).toString(10);
      } catch {
        return config.chainId.toLowerCase();
      }
    });
    if (new Set(chainIds).size !== chainIds.length) {
      throw new Error("Chain IDs must be unique");
    }
    this.observers = [...configs]
      .sort((a, b) => BigInt(a.chainId) < BigInt(b.chainId) ? -1 : BigInt(a.chainId) > BigInt(b.chainId) ? 1 : a.chainId.localeCompare(b.chainId))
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
      chains: [...chains].sort((a, b) =>
        BigInt(a.chainId) < BigInt(b.chainId) ? -1 :
          BigInt(a.chainId) > BigInt(b.chainId) ? 1 : a.chainId.localeCompare(b.chainId),
      ),
    };
  }
}
