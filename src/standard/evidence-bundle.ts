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

export interface SerializedEvidenceObservation {
  endpointId: string;
  endpointIdentity: string;
  requestedBlock: string;
  observedAt: string;
  status: "OBSERVED" | "MISSING_BLOCK" | "ERROR";
  errorCode?: "CHAIN_ID_MISMATCH" | "BLOCK_MISMATCH" | "RPC_ERROR";
  block?: {
    chainId: string;
    blockNumber: string;
    blockHash: `0x${string}`;
    parentHash: `0x${string}`;
    timestamp: number;
  };
}

export interface SioEvidenceBundle {
  bundleType: typeof SIO_EVIDENCE_BUNDLE_TYPE;
  schemaVersion: typeof SIO_EVIDENCE_BUNDLE_VERSION;
  bundleId: string;
  createdAt: string;
  provenance: EvidenceBundleProvenance;
  observations: SerializedEvidenceObservation[];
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
  observations?: readonly SerializedEvidenceObservation[];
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

function sanitizeSourceEndpoint(endpoint: string): string {
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error("Source endpoint must be a valid HTTP(S) URL");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Source endpoint must use HTTP(S)");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Source endpoint must not contain embedded credentials");
  }
  return parsed.protocol + "//" + parsed.host + parsed.pathname;
}

function canonicalizeEvidenceBundle(bundle: SioEvidenceBundle): SioEvidenceBundle {
  return {
    ...bundle,
    provenance: { ...bundle.provenance },
    observations: [...bundle.observations].sort((a, b) =>
      BigInt(a.requestedBlock) === BigInt(b.requestedBlock)
        ? a.endpointId.localeCompare(b.endpointId)
        : BigInt(a.requestedBlock) < BigInt(b.requestedBlock) ? -1 : 1,
    ),
    graph: {
      blocks: [...bundle.graph.blocks].sort((a, b) => compareBlock(a, b)),
      dependencies: [...bundle.graph.dependencies].sort((a, b) =>
        compareBlock(a.source, b.source) ||
        compareBlock(a.dependent, b.dependent) ||
        a.messageIdentifier.logIndex - b.messageIdentifier.logIndex,
      ),
    },
    limitations: [...new Set(bundle.limitations)].sort(),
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
      ...(input.provenance.sourceEndpoint !== undefined
        ? { sourceEndpoint: sanitizeSourceEndpoint(input.provenance.sourceEndpoint) }
        : {}),
    },
    observations: [...(input.observations ?? [])].map(observation => ({
      ...observation,
      observedAt: new Date(observation.observedAt).toISOString(),
      ...(observation.block ? { block: { ...observation.block } } : {}),
    })).sort((a, b) =>
      BigInt(a.requestedBlock) === BigInt(b.requestedBlock)
        ? a.endpointId.localeCompare(b.endpointId)
        : BigInt(a.requestedBlock) < BigInt(b.requestedBlock) ? -1 : 1,
    ),
    graph: { blocks, dependencies },
    limitations: [...new Set(input.limitations ?? [
      "This bundle contains observations and derived graph evidence, not protocol truth.",
      "Bundle completeness is limited to the source adapter and supplied graph snapshot.",
    ])].sort(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validBlockRef(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return typeof value.chainId === "string" && value.chainId.trim().length > 0 &&
    typeof value.blockNumber === "string" &&
    /^(0|[1-9][0-9]*)$/.test(value.blockNumber) &&
    typeof value.blockHash === "string" &&
    /^0x[0-9a-f]{64}$/i.test(value.blockHash);
}

export function validateEvidenceBundle(value: unknown): EvidenceBundleValidation {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return { valid: false, errors: ["Bundle must be a JSON object"] };
  }
  const bundle = value as unknown as Partial<SioEvidenceBundle>;
  if (bundle.bundleType !== SIO_EVIDENCE_BUNDLE_TYPE) errors.push("Unsupported bundle type");
  if (bundle.schemaVersion !== SIO_EVIDENCE_BUNDLE_VERSION) errors.push("Unsupported schema version");
  if (typeof bundle.bundleId !== "string" || !bundle.bundleId.trim()) errors.push("Bundle ID is required");
  if (typeof bundle.createdAt !== "string" || !Number.isFinite(Date.parse(bundle.createdAt))) {
    errors.push("Bundle creation time is invalid");
  }

  const provenance = isRecord(bundle.provenance) ? bundle.provenance : null;
  if (!provenance ||
      typeof provenance.adapterId !== "string" || !provenance.adapterId.trim() ||
      typeof provenance.adapterVersion !== "string" || !provenance.adapterVersion.trim() ||
      typeof provenance.sourceId !== "string" || !provenance.sourceId.trim() ||
      typeof provenance.collectedAt !== "string" ||
      !Number.isFinite(Date.parse(provenance.collectedAt)) ||
      (provenance.sourceEndpoint !== undefined && typeof provenance.sourceEndpoint !== "string")) {
    errors.push("Bundle provenance is incomplete or invalid");
  }

  const graph = isRecord(bundle.graph) ? bundle.graph : null;
  if (!Array.isArray(bundle.observations)) {
    errors.push("Observations must be an array");
  } else {
    for (const [index, rawObservation] of bundle.observations.entries()) {
      if (!isRecord(rawObservation) ||
          typeof rawObservation.endpointId !== "string" || !rawObservation.endpointId.trim() ||
          typeof rawObservation.endpointIdentity !== "string" || !rawObservation.endpointIdentity.trim() ||
          typeof rawObservation.requestedBlock !== "string" ||
          !/^(0|[1-9][0-9]*)$/.test(rawObservation.requestedBlock) ||
          typeof rawObservation.observedAt !== "string" ||
          !Number.isFinite(Date.parse(rawObservation.observedAt)) ||
          !["OBSERVED", "MISSING_BLOCK", "ERROR"].includes(String(rawObservation.status))) {
        errors.push("Invalid observation at index " + index);
        continue;
      }
      if (rawObservation.status === "OBSERVED") {
        const observedBlock = rawObservation.block;
        if (!isRecord(observedBlock) ||
            !validBlockRef(observedBlock) ||
            typeof observedBlock.parentHash !== "string" ||
            !/^0x[0-9a-f]{64}$/i.test(observedBlock.parentHash) ||
            typeof observedBlock.timestamp !== "number" ||
            !Number.isFinite(observedBlock.timestamp)) {
          errors.push("Observed block is invalid at index " + index);
        }
      }
      if (rawObservation.status === "ERROR" &&
          !["CHAIN_ID_MISMATCH", "BLOCK_MISMATCH", "RPC_ERROR"].includes(String(rawObservation.errorCode))) {
        errors.push("Error observation requires a recognized error code at index " + index);
      }
    }
  }

  if (!graph || !Array.isArray(graph.blocks) || !Array.isArray(graph.dependencies)) {
    errors.push("Graph blocks and dependencies are required arrays");
  } else {
    for (const [index, rawBlock] of graph.blocks.entries()) {
      if (!validBlockRef(rawBlock) || !isRecord(rawBlock) ||
          typeof rawBlock.parentHash !== "string" ||
          !/^0x[0-9a-f]{64}$/i.test(rawBlock.parentHash) ||
          typeof rawBlock.timestamp !== "number" ||
          !Number.isFinite(rawBlock.timestamp) || rawBlock.timestamp < 0) {
        errors.push("Invalid block at index " + index);
      }
    }
    for (const [index, rawEdge] of graph.dependencies.entries()) {
      if (!isRecord(rawEdge)) {
        errors.push("Invalid dependency at index " + index);
        continue;
      }
      const message = isRecord(rawEdge.messageIdentifier)
        ? rawEdge.messageIdentifier
        : null;
      if (!validBlockRef(rawEdge.source) || !validBlockRef(rawEdge.dependent) ||
          !message ||
          typeof message.origin !== "string" ||
          !/^0x[0-9a-f]{40}$/i.test(message.origin) ||
          typeof message.blockNumber !== "string" ||
          !/^(0|[1-9][0-9]*)$/.test(message.blockNumber) ||
          !Number.isInteger(message.logIndex) || (message.logIndex as number) < 0 ||
          typeof message.timestamp !== "number" || !Number.isFinite(message.timestamp) ||
          typeof message.chainId !== "string" || !message.chainId.trim() ||
          rawEdge.origin !== "MESSAGE_RELAY" ||
          !["CONFIRMED", "INCOMPLETE", "CONFLICTING", "UNKNOWN"].includes(String(rawEdge.evidenceStatus))) {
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
  return JSON.stringify(canonicalizeEvidenceBundle(bundle), null, 2);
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
