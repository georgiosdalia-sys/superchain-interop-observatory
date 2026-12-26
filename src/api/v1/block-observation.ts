import {
  MultiEndpointBlockObserver,
  type ChainObservationConfig,
} from "../../ingestion/multi-endpoint-observer.js";

export type BlockObservationLookup =
  | { status: "NOT_CONFIGURED" }
  | { status: "CHAIN_NOT_CONFIGURED"; configuredChainIds: string[] }
  | {
      status: "OBSERVED";
      observation: Awaited<ReturnType<MultiEndpointBlockObserver["observeBlock"]>>;
    };

function parseConfigurations(raw: string | undefined): ChainObservationConfig[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("SIO_OBSERVATION_CHAINS_JSON must be valid JSON");
  }
  if (!Array.isArray(value) || value.length > 20) {
    throw new Error("SIO_OBSERVATION_CHAINS_JSON must be an array of at most 20 chain configurations");
  }
  for (const item of value) {
    if (
      typeof item !== "object" || item === null ||
      typeof (item as Record<string, unknown>).chainId !== "string" ||
      typeof (item as Record<string, unknown>).configurationVersion !== "string" ||
      !Array.isArray((item as Record<string, unknown>).endpoints)
    ) {
      throw new Error("Each observation chain requires chainId, configurationVersion, and endpoints");
    }
  }
  return value as ChainObservationConfig[];
}

export function validateBlockTag(value: string): string {
  if (value === "latest" || value === "safe" || value === "finalized") return value;
  if (/^0x[0-9a-f]{1,64}$/i.test(value) || /^[0-9]{1,20}$/.test(value)) return value;
  throw new Error("block must be latest, safe, finalized, a decimal height, or a hex height");
}

/**
 * Collects a read-only, per-endpoint observation for one configured chain.
 * Endpoint agreement is descriptive evidence only, never a canonicality claim.
 */
export async function observeConfiguredBlock(
  chainId: string,
  blockTag: string,
  rawConfig = process.env.SIO_OBSERVATION_CHAINS_JSON,
): Promise<BlockObservationLookup> {
  const normalizedBlockTag = validateBlockTag(blockTag);
  const configs = parseConfigurations(rawConfig);
  if (configs.length === 0) return { status: "NOT_CONFIGURED" };
  const config = configs.find(item => {
    try {
      return BigInt(item.chainId).toString(10) === BigInt(chainId).toString(10);
    } catch {
      return item.chainId.toLowerCase() === chainId.toLowerCase();
    }
  });
  if (!config) {
    return {
      status: "CHAIN_NOT_CONFIGURED",
      configuredChainIds: configs.map(item => item.chainId).sort(),
    };
  }
  const observation = await new MultiEndpointBlockObserver(config).observeBlock(
    normalizedBlockTag,
  );
  return { status: "OBSERVED", observation };
}
