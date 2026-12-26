import type { BlockRef, MessageIdentifier } from "../../domain/types.js";
import type { DependencyRiskPreflightReport } from "../../risk/dependency-risk-preflight.js";
import type { ConditionalRecoveryProjection } from "../../recovery/prediction-recovery.js";

export const RESILIENCE_PASSPORT_SCHEMA_VERSION = "1.0.0" as const;

export interface ResiliencePassportEvidenceReference {
  type: string;
  source?: BlockRef;
  dependent?: BlockRef;
  affectedBlock?: BlockRef;
  messageIdentifier?: MessageIdentifier;
  evidenceStatus?: string;
}

export interface ResiliencePassport {
  passportType: "SIO_RESILIENCE_PASSPORT";
  schemaVersion: typeof RESILIENCE_PASSPORT_SCHEMA_VERSION;
  passportId: string;
  issuedAt: string;
  subject: {
    chainIds: string[];
    blocks: BlockRef[];
  };
  scenario: {
    id: string;
    description: string;
    hypotheticalReorgedBlocks: BlockRef[];
  };
  assessment: DependencyRiskPreflightReport["assessment"];
  evidenceCompleteness: DependencyRiskPreflightReport["evidenceCompleteness"];
  dependencyExposure: {
    impactedBlockCount: number;
    confirmedDependencyCount: number;
    uncertainDependencyCount: number;
    findingCount: number;
  };
  conditionalProjection: {
    status: ConditionalRecoveryProjection["status"];
    statement: string;
    guidance: ConditionalRecoveryProjection["guidance"];
  };
  evidenceReferences: ResiliencePassportEvidenceReference[];
  assumptions: string[];
  limitations: string[];
}

export interface CreateResiliencePassportInput {
  passportId: string;
  issuedAt: string;
  preflight: DependencyRiskPreflightReport;
  projection: ConditionalRecoveryProjection;
}

function compareBlock(a: BlockRef, b: BlockRef): number {
  return [
    a.chainId,
    a.blockNumber.toString().padStart(40, "0"),
    a.blockHash.toLowerCase(),
  ].join(":").localeCompare([
    b.chainId,
    b.blockNumber.toString().padStart(40, "0"),
    b.blockHash.toLowerCase(),
  ].join(":"));
}

function uniqueBlocks(blocks: readonly BlockRef[]): BlockRef[] {
  const values = new Map<string, BlockRef>();
  for (const block of blocks) {
    const key = block.chainId + ":" + block.blockNumber + ":" + block.blockHash.toLowerCase();
    values.set(key, { ...block });
  }
  return [...values.values()].sort(compareBlock);
}

/**
 * Creates a public-safe, evidence-backed passport. The caller supplies
 * issuedAt so identical inputs can produce deterministic serialized output.
 */
export function createResiliencePassport(
  input: CreateResiliencePassportInput,
): ResiliencePassport {
  if (!input.passportId.trim()) throw new Error("Passport ID is required");
  if (!Number.isFinite(Date.parse(input.issuedAt))) {
    throw new Error("issuedAt must be a valid ISO-compatible timestamp");
  }
  if (input.projection.sourcePreflightId !== input.preflight.scenarioId) {
    throw new Error("Projection and preflight scenario IDs must match");
  }

  const blocks = uniqueBlocks([
    ...input.preflight.hypotheticalReorgedBlocks,
    ...input.preflight.impactedBlocks,
  ]);
  const chainIds = [...new Set(blocks.map(block => block.chainId))].sort();
  const evidenceReferences: ResiliencePassportEvidenceReference[] =
    input.preflight.findings.map(finding => ({
      type: finding.type,
      ...(finding.source ? { source: { ...finding.source } } : {}),
      ...(finding.dependent ? { dependent: { ...finding.dependent } } : {}),
      ...(finding.affectedBlock ? { affectedBlock: { ...finding.affectedBlock } } : {}),
      ...(finding.messageIdentifier
        ? { messageIdentifier: { ...finding.messageIdentifier } }
        : {}),
      ...(finding.evidenceStatus ? { evidenceStatus: finding.evidenceStatus } : {}),
    }));

  return {
    passportType: "SIO_RESILIENCE_PASSPORT",
    schemaVersion: RESILIENCE_PASSPORT_SCHEMA_VERSION,
    passportId: input.passportId,
    issuedAt: new Date(input.issuedAt).toISOString(),
    subject: { chainIds, blocks },
    scenario: {
      id: input.preflight.scenarioId,
      description: input.preflight.scenarioDescription,
      hypotheticalReorgedBlocks: input.preflight.hypotheticalReorgedBlocks.map(
        block => ({ ...block }),
      ),
    },
    assessment: input.preflight.assessment,
    evidenceCompleteness: input.preflight.evidenceCompleteness,
    dependencyExposure: {
      impactedBlockCount: input.preflight.counts.impactedBlocks,
      confirmedDependencyCount: input.preflight.counts.confirmedDependencies,
      uncertainDependencyCount: input.preflight.counts.uncertainDependencies,
      findingCount: input.preflight.counts.findings,
    },
    conditionalProjection: {
      status: input.projection.status,
      statement: input.projection.conditionalStatement,
      guidance: [...input.projection.guidance],
    },
    evidenceReferences,
    assumptions: [...input.preflight.assumptions, ...input.projection.assumptions],
    limitations: [...new Set([...input.preflight.limitations, ...input.projection.limitations])],
  };
}

export interface PassportListQuery {
  chainId?: string;
  limit?: number;
  offset?: number;
}

export interface PassportListResult {
  apiVersion: "v1";
  schemaVersion: typeof RESILIENCE_PASSPORT_SCHEMA_VERSION;
  total: number;
  limit: number;
  offset: number;
  items: ResiliencePassport[];
}

export class PublicObservatoryReadModel {
  private readonly passports: readonly ResiliencePassport[];

  constructor(passports: readonly ResiliencePassport[]) {
    const ids = passports.map(passport => passport.passportId);
    if (new Set(ids).size !== ids.length) {
      throw new Error("Passport IDs must be unique");
    }
    this.passports = passports.map(passport => structuredClone(passport));
  }

  getPassport(passportId: string): ResiliencePassport | undefined {
    const passport = this.passports.find(item => item.passportId === passportId);
    return passport ? structuredClone(passport) : undefined;
  }

  listPassports(query: PassportListQuery = {}): PassportListResult {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new Error("limit must be an integer between 1 and 100");
    }
    if (!Number.isInteger(offset) || offset < 0) {
      throw new Error("offset must be a non-negative integer");
    }

    const filtered = this.passports
      .filter(passport => !query.chainId || passport.subject.chainIds.includes(query.chainId))
      .sort((a, b) =>
        b.issuedAt.localeCompare(a.issuedAt) ||
        a.passportId.localeCompare(b.passportId),
      );
    return {
      apiVersion: "v1",
      schemaVersion: RESILIENCE_PASSPORT_SCHEMA_VERSION,
      total: filtered.length,
      limit,
      offset,
      items: filtered.slice(offset, offset + limit).map(passport => structuredClone(passport)),
    };
  }
}
