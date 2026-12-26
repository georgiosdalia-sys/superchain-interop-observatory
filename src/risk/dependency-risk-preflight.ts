import type { BlockRef, DependencyEdge } from "../domain/types.js";
import { getBlockKey, type DependencyGraph } from "../graph/dependency-graph.js";
import {
  analyzeReorgImpact,
  type ReorgImpactResult,
  type ReorgUncertaintyReason,
} from "../graph/reorg-impact.js";

export interface DependencyRiskScenario {
  id: string;
  description: string;
  hypotheticalReorgedBlocks: readonly BlockRef[];
}

export type DependencyRiskAssessment =
  | "EXPOSURE_IDENTIFIED"
  | "NO_EXPOSURE_OBSERVED"
  | "INCOMPLETE";

export type DependencyRiskFindingType =
  | "CONFIRMED_DEPENDENCY_EXPOSURE"
  | "UNCERTAIN_DEPENDENCY_EXPOSURE"
  | "UNREGISTERED_REORGED_BLOCK"
  | "MISSING_DEPENDENCY_BLOCK"
  | "MISSING_PARENT_REFERENCE";

export interface DependencyRiskFinding {
  type: DependencyRiskFindingType;
  source?: BlockRef;
  dependent?: BlockRef;
  evidenceStatus?: DependencyEdge["evidenceStatus"];
  messageIdentifier?: DependencyEdge["messageIdentifier"];
  affectedBlock?: BlockRef;
  explanation: string;
}

export interface DependencyRiskPreflightReport {
  scenarioId: string;
  scenarioDescription: string;
  assessment: DependencyRiskAssessment;
  evidenceCompleteness: "COMPLETE" | "INCOMPLETE";
  hypotheticalReorgedBlocks: BlockRef[];
  impactedBlocks: BlockRef[];
  confirmedDependencies: DependencyEdge[];
  uncertainDependencies: DependencyEdge[];
  findings: DependencyRiskFinding[];
  uncertaintyReasons: ReorgUncertaintyReason[];
  counts: {
    impactedBlocks: number;
    confirmedDependencies: number;
    uncertainDependencies: number;
    findings: number;
  };
  assumptions: string[];
  limitations: string[];
}

function compareBlockRefs(a: BlockRef, b: BlockRef): number {
  return getBlockKey(a).localeCompare(getBlockKey(b));
}

function dependencyFinding(
  edge: DependencyEdge,
  confirmed: boolean,
): DependencyRiskFinding {
  return {
    type: confirmed
      ? "CONFIRMED_DEPENDENCY_EXPOSURE"
      : "UNCERTAIN_DEPENDENCY_EXPOSURE",
    source: { ...edge.source },
    dependent: { ...edge.dependent },
    evidenceStatus: edge.evidenceStatus,
    messageIdentifier: { ...edge.messageIdentifier },
    explanation: confirmed
      ? "A confirmed dependency intersects the hypothetical reorganization impact set."
      : "A dependency intersects the hypothetical impact set, but its evidence is not confirmed.",
  };
}

function findingsForImpact(impact: ReorgImpactResult): DependencyRiskFinding[] {
  const findings: DependencyRiskFinding[] = [
    ...impact.confirmedDependencies.map(edge => dependencyFinding(edge, true)),
    ...impact.uncertainDependencies.map(edge => dependencyFinding(edge, false)),
    ...impact.unregisteredReorgedBlocks.map(block => ({
      type: "UNREGISTERED_REORGED_BLOCK" as const,
      affectedBlock: { ...block },
      explanation: "The hypothetical reorganization references a block absent from the graph.",
    })),
    ...impact.missingDependencyBlocks.map(block => ({
      type: "MISSING_DEPENDENCY_BLOCK" as const,
      affectedBlock: { ...block },
      explanation: "A dependency endpoint is missing from the graph snapshot.",
    })),
    ...impact.missingParentReferences.map(reference => ({
      type: "MISSING_PARENT_REFERENCE" as const,
      affectedBlock: { ...reference.child },
      explanation: "The affected block references a parent that is absent from the graph snapshot.",
    })),
  ];

  const order: Record<DependencyRiskFindingType, number> = {
    CONFIRMED_DEPENDENCY_EXPOSURE: 0,
    UNCERTAIN_DEPENDENCY_EXPOSURE: 1,
    UNREGISTERED_REORGED_BLOCK: 2,
    MISSING_DEPENDENCY_BLOCK: 3,
    MISSING_PARENT_REFERENCE: 4,
  };
  const findingKey = (finding: DependencyRiskFinding): string =>
    getBlockKey(finding.source ?? finding.affectedBlock ?? {
      chainId: "",
      blockNumber: 0n,
      blockHash: "0x" as `0x${string}`,
    }) + "|" + (finding.dependent ? getBlockKey(finding.dependent) : "");
  return findings.sort((a, b) =>
    order[a.type] - order[b.type] ||
    findingKey(a).localeCompare(findingKey(b)),
  );
}

/**
 * Produces an evidence-backed preflight report for a hypothetical source-block
 * reorganization. It describes graph exposure and uncertainty only; it does
 * not predict that a reorganization will occur or claim protocol safety.
 */
export function analyzeDependencyRiskPreflight(
  graph: DependencyGraph,
  scenario: DependencyRiskScenario,
): DependencyRiskPreflightReport {
  if (!scenario.id.trim()) throw new Error("Scenario id is required");
  if (!scenario.description.trim()) throw new Error("Scenario description is required");
  if (scenario.hypotheticalReorgedBlocks.length === 0) {
    throw new Error("At least one hypothetical reorged block is required");
  }

  const reorgedBlocks = [...scenario.hypotheticalReorgedBlocks]
    .map(block => ({ ...block }))
    .sort(compareBlockRefs);
  const impact = analyzeReorgImpact(graph, reorgedBlocks);
  const findings = findingsForImpact(impact);
  const evidenceCompleteness = impact.analysisStatus === "COMPLETE"
    ? "COMPLETE"
    : "INCOMPLETE";
  const assessment: DependencyRiskAssessment = evidenceCompleteness === "INCOMPLETE"
    ? "INCOMPLETE"
    : impact.confirmedDependencies.length > 0
      ? "EXPOSURE_IDENTIFIED"
      : "NO_EXPOSURE_OBSERVED";

  return {
    scenarioId: scenario.id,
    scenarioDescription: scenario.description,
    assessment,
    evidenceCompleteness,
    hypotheticalReorgedBlocks: reorgedBlocks,
    impactedBlocks: impact.impactedBlocks,
    confirmedDependencies: impact.confirmedDependencies,
    uncertainDependencies: impact.uncertainDependencies,
    findings,
    uncertaintyReasons: impact.uncertaintyReasons,
    counts: {
      impactedBlocks: impact.impactedBlockCount,
      confirmedDependencies: impact.confirmedDependencies.length,
      uncertainDependencies: impact.uncertainDependencies.length,
      findings: findings.length,
    },
    assumptions: [
      "The supplied block set is a hypothetical reorganization input, not a prediction that a reorganization will occur.",
      "Only confirmed dependency edges propagate impact through the graph.",
      "All conclusions are limited to the graph and evidence supplied in this scenario.",
    ],
    limitations: [
      "NO_EXPOSURE_OBSERVED is not a SAFE, canonicality, validity, or finality assertion.",
      "Incomplete or missing graph evidence prevents a complete exposure assessment.",
      "The report does not recommend or execute transactions, protocol actions, or sequencer interventions.",
    ],
  };
}
