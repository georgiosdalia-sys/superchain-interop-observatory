import type {
  DependencyGraphSnapshot,
  EvidenceStatus,
} from "../domain/types.js";

export const SIO_EVIDENCE_BUNDLE_VERSION = "1.0.0" as const;
export const SIO_EVIDENCE_BUNDLE_TYPE = "SIO_EVIDENCE_BUNDLE" as const;

export interface EvidenceBundleProvenance {
  adapterId: string;
  adapterVersion: string;
  collectedAt: string;
  sourceId: string;
  sourceEndpoint?: string;
}

export interface SerializedBlockRef {
  chainId: string;
  blockNumber: string;
  blockHash: `0x${string}`;
}

export interface SerializedDependency {
  source: SerializedBlockRef;
  dependent: SerializedBlockRef;
  messageIdentifier: {
    origin: `0x${string}`;
    blockNumber: string;
    logIndex: number;
    timestamp: number;
    chainId: string;
  };
  origin: "MESSAGE_RELAY";
  evidenceStatus: EvidenceStatus;
}

export interface SioEvidenceBundle {
  bundleType: typeof SIO_EVIDENCE_BUNDLE_TYPE;
  schemaVersion: typeof SIO_EVIDENCE_BUNDLE_VERSION;
  bundleId: string;
  createdAt: string;
  provenance: EvidenceBundleProvenance;
  graph: {
    blocks: Array<{
      chainId: string;
      blockNumber: string;
      blockHash: `0x${string}`;
      parentHash: `0x${string}`;
      timestamp: number;
    }>;
    dependencies: SerializedDependency[];
  };
  limitations: string[];
}

export interface CreateEvidenceBundleInput {
  bundleId: string;
  createdAt: string;
  provenance: EvidenceBundleProvenance;
  graph: DependencyGraphSnapshot;
  limitations?: readonly string[];
}

export interface EvidenceBundleValidation {
  valid: boolean;
  errors: string[];
}

function compareBlock(a: { chainId: string; blockNumber: string; blockHash: string },
  b: { chainId: string; blockNumber: string; blockHash: string }): number {
  const chain = a.chainId.localeCompare(b.chainId);
  if (chain !== 0) return chain;
  const left = BigInt(a.blockNumber);
  const right = BigInt(b.blockNumber);
  if (left !== right) return left < right ? -1 : 1;
  return a.blockHash.toLowerCase().localeCompare(b.blockHash.toLowerCase());
}

function serializeBlock(block: {
  chainId: string;
  blockNumber: bigint;
  blockHash: `0x${string}`;
}): SerializedBlockRef {
  return {
    chainId: block.chainId,
    blockNumber: block.blockNumber.toString(),
    blockHash: block.blockHash,
  };
}

export function createEvidenceBundle(
  input: CreateEvidenceBundleInput,
): SioEvidenceBundle {
  if (!input.bundleId.trim()) throw new Error("Bundle ID is required");
  if (!Number.isFinite(Date.parse(input.createdAt))) {
    throw new Error("Bundle creation time must be a valid timestamp");
  }
  if (!input.provenance.adapterId.trim() || !input.provenance.adapterVersion.trim() ||
      !input.provenance.sourceId.trim()) {
    throw new Error("Adapter and source provenance fields are required");
  }
  if (!Number.isFinite(Date.parse(input.provenance.collectedAt))) {
    throw new Error("Collection time must be a valid timestamp");
  }

  const blocks = input.graph.blocks.map(block => ({
    chainId: block.chainId,
    blockNumber: block.blockNumber.toString(),
    blockHash: block.blockHash,
    parentHash: block.parentHash,
    timestamp: block.timestamp,
  })).sort((a, b) => compareBlock(a, b));

  const dependencies = input.graph.dependencies.map(edge => ({
    source: serializeBlock(edge.source),
    dependent: serializeBlock(edge.dependent),
    messageIdentifier: {
      origin: edge.messageIdentifier.origin,
      blockNumber: edge.messageIdentifier.blockNumber.toString(),
      logIndex: edge.messageIdentifier.logIndex,
      timestamp: edge.messageIdentifier.timestamp,
      chainId: edge.messageIdentifier.chainId,
    },
    origin: edge.origin,
    evidenceStatus: edge.evidenceStatus,
  })).sort((a, b) =>
    compareBlock(a.source, b.source) ||
    compareBlock(a.dependent, b.dependent) ||
    a.messageIdentifier.logIndex - b.messageIdentifier.logIndex,
  );

  return {
    bundleType: SIO_EVIDENCE_BUNDLE_TYPE,
    schemaVersion: SIO_EVIDENCE_BUNDLE_VERSION,
    bundleId: input.bundleId,
    createdAt: new Date(input.createdAt).toISOString(),
    provenance: {
      ...input.provenance,
      collectedAt: new Date(input.provenance.collectedAt).toISOString(),
    },
    graph: { blocks, dependencies },
    limitations: [...new Set(input.limitations ?? [
      "This bundle contains observations and derived graph evidence, not protocol truth.",
      "Bundle completeness is limited to the source adapter and supplied graph snapshot.",
    ])].sort(),
  };
}

export function validateEvidenceBundle(value: unknown): EvidenceBundleValidation {
  const errors: string[] = [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { valid: false, errors: ["Bundle must be a JSON object"] };
  }
  const bundle = value as Partial<SioEvidenceBundle>;
  if (bundle.bundleType !== SIO_EVIDENCE_BUNDLE_TYPE) errors.push("Unsupported bundle type");
  if (bundle.schemaVersion !== SIO_EVIDENCE_BUNDLE_VERSION) errors.push("Unsupported schema version");
  if (typeof bundle.bundleId !== "string" || !bundle.bundleId.trim()) errors.push("Bundle ID is required");
  if (typeof bundle.createdAt !== "string" || !Number.isFinite(Date.parse(bundle.createdAt))) {
    errors.push("Bundle creation time is invalid");
  }
  if (!bundle.provenance || typeof bundle.provenance.adapterId !== "string" ||
      typeof bundle.provenance.adapterVersion !== "string" ||
      typeof bundle.provenance.sourceId !== "string" ||
      typeof bundle.provenance.collectedAt !== "string" ||
      !Number.isFinite(Date.parse(bundle.provenance.collectedAt))) {
    errors.push("Bundle provenance is incomplete or invalid");
  }
  if (!bundle.graph || !Array.isArray(bundle.graph.blocks) ||
      !Array.isArray(bundle.graph.dependencies)) {
    errors.push("Graph blocks and dependencies are required arrays");
  } else {
    for (const [index, block] of bundle.graph.blocks.entries()) {
      if (!/^(0|[1-9][0-9]*)$/.test(block.blockNumber) ||
          !block.chainId || !/^0x[0-9a-f]{64}$/i.test(block.blockHash) ||
          !/^0x[0-9a-f]{64}$/i.test(block.parentHash) ||
          !Number.isFinite(block.timestamp)) {
        errors.push("Invalid block at index " + index);
      }
    }
    for (const [index, edge] of bundle.graph.dependencies.entries()) {
      if (!/^(0|[1-9][0-9]*)$/.test(edge.source.blockNumber) ||
          !/^(0|[1-9][0-9]*)$/.test(edge.dependent.blockNumber) ||
          !/^(0|[1-9][0-9]*)$/.test(edge.messageIdentifier.blockNumber) ||
          !["CONFIRMED", "INCOMPLETE", "CONFLICTING", "UNKNOWN"].includes(edge.evidenceStatus)) {
        errors.push("Invalid dependency at index " + index);
      }
    }
  }
  if (!Array.isArray(bundle.limitations) ||
      bundle.limitations.some(item => typeof item !== "string")) {
    errors.push("Limitations must be a string array");
  }
  return { valid: errors.length === 0, errors };
}

export function serializeEvidenceBundle(bundle: SioEvidenceBundle): string {
  const validation = validateEvidenceBundle(bundle);
  if (!validation.valid) throw new Error("Invalid evidence bundle: " + validation.errors.join("; "));
  return JSON.stringify(bundle, null, 2);
}

export function deserializeEvidenceBundle(serialized: string): SioEvidenceBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error("Evidence bundle must be valid JSON");
  }
  const validation = validateEvidenceBundle(parsed);
  if (!validation.valid) throw new Error("Invalid evidence bundle: " + validation.errors.join("; "));
  return parsed as SioEvidenceBundle;
}
