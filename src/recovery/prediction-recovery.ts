import type { DependencyRiskPreflightReport } from "../risk/dependency-risk-preflight.js";

export type ConditionalProjectionStatus =
  | "CONDITIONAL_IMPACT"
  | "NO_EXPOSURE_OBSERVED"
  | "UNRESOLVED";

export type RecoveryGuidanceAction =
  | "REOBSERVE_AFFECTED_CHAINS"
  | "REPLAY_AFFECTED_DEPENDENCIES"
  | "REVALIDATE_MESSAGE_EVIDENCE"
  | "RECOLLECT_MISSING_EVIDENCE"
  | "REASSESS_SAFETY_AFTER_EVIDENCE"
  | "RETAIN_BASELINE_EVIDENCE"
  | "REASSESS_IF_INPUTS_CHANGE";

export interface ConditionalRecoveryProjection {
  scenarioId: string;
  sourcePreflightId: string;
  status: ConditionalProjectionStatus;
  evidenceCompleteness: "COMPLETE" | "INCOMPLETE";
  conditionalStatement: string;
  affectedBlocks: DependencyRiskPreflightReport["impactedBlocks"];
  confirmedDependencyCount: number;
  uncertainDependencyCount: number;
  guidance: RecoveryGuidanceAction[];
  assumptions: string[];
  limitations: string[];
}

export interface RecoveryScenarioComparison {
  scenarioId: string;
  status: ConditionalProjectionStatus;
  evidenceCompleteness: "COMPLETE" | "INCOMPLETE";
  affectedBlockCount: number;
  confirmedDependencyCount: number;
  uncertainDependencyCount: number;
}

export interface RecoveryScenarioComparisonReport {
  comparisons: RecoveryScenarioComparison[];
  comparisonBasis: string[];
  limitations: string[];
}

/**
 * Converts a dependency preflight report into a conditional, evidence-bounded
 * projection and read-only recovery checklist. It does not estimate the
 * probability or timing of a future reorganization.
 */
export function projectRecoveryScenario(
  preflight: DependencyRiskPreflightReport,
): ConditionalRecoveryProjection {
  let status: ConditionalProjectionStatus;
  let conditionalStatement: string;
  let guidance: RecoveryGuidanceAction[];

  if (preflight.assessment === "INCOMPLETE") {
    status = "UNRESOLVED";
    conditionalStatement =
      "The scenario outcome cannot be fully assessed because required graph or dependency evidence is incomplete.";
    guidance = [
      "RECOLLECT_MISSING_EVIDENCE",
      "REOBSERVE_AFFECTED_CHAINS",
      "REPLAY_AFFECTED_DEPENDENCIES",
      "REASSESS_SAFETY_AFTER_EVIDENCE",
    ];
  } else if (preflight.assessment === "EXPOSURE_IDENTIFIED") {
    status = "CONDITIONAL_IMPACT";
    conditionalStatement =
      "If the supplied hypothetical reorganization occurs, the listed blocks and confirmed dependency paths are within the calculated impact set.";
    guidance = [
      "REOBSERVE_AFFECTED_CHAINS",
      "REPLAY_AFFECTED_DEPENDENCIES",
      "REVALIDATE_MESSAGE_EVIDENCE",
      "REASSESS_SAFETY_AFTER_EVIDENCE",
    ];
  } else {
    status = "NO_EXPOSURE_OBSERVED";
    conditionalStatement =
      "No confirmed dependency exposure was observed in the supplied complete graph view for this hypothetical scenario.";
    guidance = [
      "RETAIN_BASELINE_EVIDENCE",
      "REASSESS_IF_INPUTS_CHANGE",
    ];
  }

  return {
    scenarioId: preflight.scenarioId,
    sourcePreflightId: preflight.scenarioId,
    status,
    evidenceCompleteness: preflight.evidenceCompleteness,
    conditionalStatement,
    affectedBlocks: preflight.impactedBlocks.map(block => ({ ...block })),
    confirmedDependencyCount: preflight.confirmedDependencies.length,
    uncertainDependencyCount: preflight.uncertainDependencies.length,
    guidance,
    assumptions: [
      "The projection is conditional on the hypothetical reorganization supplied to preflight.",
      "The projection describes graph-derived exposure, not a forecast of chain behavior.",
      "Recovery guidance is limited to read-only evidence collection, replay, and reassessment.",
    ],
    limitations: [
      "No probability, occurrence time, or protocol outcome is predicted.",
      "NO_EXPOSURE_OBSERVED is not a SAFE, validity, canonicality, or finality assertion.",
      "No transaction signing, submission, sequencer control, or protocol intervention is performed.",
    ],
  };
}

/**
 * Compares alternative scenario outputs using explicit evidence and impact
 * counts only. The result is a comparison table, not a severity ranking.
 */
export function compareRecoveryScenarios(
  projections: readonly ConditionalRecoveryProjection[],
): RecoveryScenarioComparisonReport {
  const ids = projections.map(item => item.scenarioId);
  if (new Set(ids).size !== ids.length) {
    throw new Error("Recovery scenario IDs must be unique");
  }

  const comparisons = projections.map(item => ({
    scenarioId: item.scenarioId,
    status: item.status,
    evidenceCompleteness: item.evidenceCompleteness,
    affectedBlockCount: item.affectedBlocks.length,
    confirmedDependencyCount: item.confirmedDependencyCount,
    uncertainDependencyCount: item.uncertainDependencyCount,
  })).sort((a, b) => a.scenarioId.localeCompare(b.scenarioId));

  return {
    comparisons,
    comparisonBasis: [
      "Evidence completeness is reported explicitly for each scenario.",
      "Affected block and dependency counts are descriptive, not probability or risk scores.",
      "Scenarios are sorted by identifier; no scenario is selected as canonical or most likely.",
    ],
    limitations: [
      "Comparisons are only as complete as each scenario's supplied graph evidence.",
      "The comparison does not predict which scenario will occur.",
    ],
  };
}
