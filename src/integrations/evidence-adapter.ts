import {
  validateEvidenceBundle,
  type SioEvidenceBundle,
} from "../standard/evidence-bundle.js";

export type EvidenceAdapterCapability =
  | "READ_BLOCKS"
  | "READ_DEPENDENCIES"
  | "READ_RPC_OBSERVATIONS"
  | "IMPORT_EVIDENCE_BUNDLE";

export interface EvidenceAdapterRequest {
  requestId: string;
  chainIds: readonly string[];
  fromBlock?: string;
  toBlock?: string;
}

export interface EvidenceSourceAdapter {
  readonly id: string;
  readonly version: string;
  readonly capabilities: readonly EvidenceAdapterCapability[];
  collect(request: EvidenceAdapterRequest): Promise<SioEvidenceBundle>;
}

export interface EvidenceAdapterCollection {
  adapterId: string;
  adapterVersion: string;
  requestId: string;
  bundle: SioEvidenceBundle;
}

/**
 * Registry for external read-only evidence source adapters. The capability
 * type intentionally contains no write, signing, or transaction methods.
 */
export class EvidenceAdapterRegistry {
  private readonly adapters = new Map<string, EvidenceSourceAdapter>();

  register(adapter: EvidenceSourceAdapter): void {
    if (!adapter.id.trim() || !adapter.version.trim()) {
      throw new Error("Adapter ID and version are required");
    }
    if (this.adapters.has(adapter.id)) {
      throw new Error("Adapter ID must be unique");
    }
    if (adapter.capabilities.length === 0) {
      throw new Error("At least one read capability is required");
    }
    this.adapters.set(adapter.id, adapter);
  }

  list(): Array<{
    id: string;
    version: string;
    capabilities: EvidenceAdapterCapability[];
  }> {
    return [...this.adapters.values()]
      .map(adapter => ({
        id: adapter.id,
        version: adapter.version,
        capabilities: [...new Set(adapter.capabilities)].sort(),
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  async collect(
    adapterId: string,
    request: EvidenceAdapterRequest,
  ): Promise<EvidenceAdapterCollection> {
    const adapter = this.adapters.get(adapterId);
    if (!adapter) throw new Error("Evidence adapter not found");
    if (!request.requestId.trim()) throw new Error("Request ID is required");
    if (request.chainIds.length === 0 ||
        request.chainIds.some(chainId => !chainId.trim())) {
      throw new Error("At least one valid chain ID is required");
    }
    if (request.fromBlock !== undefined &&
        !/^(0|[1-9][0-9]*)$/.test(request.fromBlock)) {
      throw new Error("fromBlock must be a non-negative decimal integer");
    }
    if (request.toBlock !== undefined &&
        !/^(0|[1-9][0-9]*)$/.test(request.toBlock)) {
      throw new Error("toBlock must be a non-negative decimal integer");
    }
    if (request.fromBlock !== undefined && request.toBlock !== undefined &&
        BigInt(request.fromBlock) > BigInt(request.toBlock)) {
      throw new Error("fromBlock must not exceed toBlock");
    }

    const bundle = await adapter.collect({
      ...request,
      chainIds: [...new Set(request.chainIds)].sort(),
    });
    const validation = validateEvidenceBundle(bundle);
    if (!validation.valid) {
      throw new Error("Adapter returned an invalid evidence bundle: " + validation.errors.join("; "));
    }
    if (bundle.provenance.adapterId !== adapter.id ||
        bundle.provenance.adapterVersion !== adapter.version) {
      throw new Error("Bundle provenance does not match the registered adapter");
    }

    return {
      adapterId: adapter.id,
      adapterVersion: adapter.version,
      requestId: request.requestId,
      bundle,
    };
  }
}
