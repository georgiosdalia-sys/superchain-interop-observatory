import type {
  BlockRef,
  DependencyEdge,
  DependencyGraphSnapshot,
  EvidenceStatus,
} from "../domain/types.js";
import { DependencyGraph, getBlockKey } from "../graph/dependency-graph.js";
import { analyzeDependencyRiskPreflight } from "../risk/dependency-risk-preflight.js";
import {
  compareRecoveryScenarios,
  projectRecoveryScenario,
  type ConditionalRecoveryProjection,
  type RecoveryScenarioComparisonReport,
} from "../recovery/prediction-recovery.js";

export type ResilienceFault =
  | {
      type: "REMOVE_BLOCK_EVIDENCE";
      block: BlockRef;
    }
  | {
      type: "ALTER_DEPENDENCY_EVIDENCE";
      source: BlockRef;
      dependent: BlockRef;
      messageLogIndex: number;
      evidenceStatus: EvidenceStatus;
    };

export interface ResilienceSimulationScenario {
  id: string;
  description: string;
  graph: DependencyGraphSnapshot;
  hypotheticalReorgedBlocks: readonly BlockRef[];
  faults?: readonly ResilienceFault[];
}

export interface ResilienceSimulationResult {
  scenarioId: string;
  description: string;
  appliedFaults: ResilienceFault[];
  graphInputCounts: {
    blocks: number;
    dependencies: number;
  };
  preflight: ReturnType<typeof analyzeDependencyRiskPreflight>;
  projection: ConditionalRecoveryProjection;
}

export interface ResilienceSimulationReport {
  simulationCount: number;
  results: ResilienceSimulationResult[];
  comparison: RecoveryScenarioComparisonReport;
  assumptions: string[];
  limitations: string[];
}

function cloneEdge(edge: DependencyEdge): DependencyEdge {
  return {
    ...edge,
    source: { ...edge.source },
    dependent: { ...edge.dependent },
    messageIdentifier: { ...edge.messageIdentifier },
  };
}

function applyFaults(
  snapshot: DependencyGraphSnapshot,
  faults: readonly ResilienceFault[],
): DependencyGraphSnapshot {
  const blocks = snapshot.blocks.map(block => ({ ...block }));
  const dependencies = snapshot.dependencies.map(cloneEdge);

  for (const fault of faults) {
    if (fault.type === "REMOVE_BLOCK_EVIDENCE") {
      const key = getBlockKey(fault.block);
      const index = blocks.findIndex(block => getBlockKey(block) === key);
      if (index < 0) throw new Error("Fault target block is not present in the graph");
      blocks.splice(index, 1);
      continue;
    }

    const target = dependencies.find(edge =>
      getBlockKey(edge.source) === getBlockKey(fault.source) &&
      getBlockKey(edge.dependent) === getBlockKey(fault.dependent) &&
      edge.messageIdentifier.logIndex === fault.messageLogIndex,
    );
    if (!target) throw new Error("Fault target dependency is not present in the graph");
    target.evidenceStatus = fault.evidenceStatus;
  }

  return { blocks, dependencies };
}

/**
 * Executes deterministic in-memory resilience scenarios against recorded
 * graph snapshots. Faults alter only the simulation copy, never the source.
 */
export function runResilienceSimulation(
  scenarios: readonly ResilienceSimulationScenario[],
): ResilienceSimulationReport {
  if (scenarios.length === 0) {
    throw new Error("At least one resilience scenario is required");
  }
  const ids = scenarios.map(scenario => scenario.id);
  if (ids.some(id => !id.trim()) || new Set(ids).size !== ids.length) {
    throw new Error("Scenario IDs must be non-empty and unique");
  }

  const results = [...scenarios]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(scenario => {
      if (!scenario.description.trim()) {
        throw new Error("Scenario description is required");
      }
      if (scenario.hypotheticalReorgedBlocks.length === 0) {
        throw new Error("Each scenario requires at least one hypothetical reorged block");
      }
      const faults = [...(scenario.faults ?? [])];
      const snapshot = applyFaults(scenario.graph, faults);
      const graph = new DependencyGraph();
      for (const block of snapshot.blocks) graph.addBlock(block);
      for (const edge of snapshot.dependencies) graph.addDependency(edge);

      const preflight = analyzeDependencyRiskPreflight(graph, {
        id: scenario.id,
        description: scenario.description,
        hypotheticalReorgedBlocks: scenario.hypotheticalReorgedBlocks,
      });
      const projection = projectRecoveryScenario(preflight);

      return {
        scenarioId: scenario.id,
        description: scenario.description,
        appliedFaults: faults,
        graphInputCounts: {
          blocks: snapshot.blocks.length,
          dependencies: snapshot.dependencies.length,
        },
        preflight,
        projection,
      };
    });

  return {
    simulationCount: results.length,
    results,
    comparison: compareRecoveryScenarios(results.map(item => item.projection)),
    assumptions: [
      "Each scenario starts from its own immutable recorded graph snapshot.",
      "Fault injection is applied only to an in-memory simulation copy.",
      "A simulated reorganization is hypothetical and is not a forecast of chain behavior.",
    ],
    limitations: [
      "This is deterministic in-memory scenario simulation, not a live multi-node test network.",
      "Results are bounded by the supplied graph snapshot and evidence semantics.",
      "No probability, time-to-event, canonicality, protocol validity, or finality is inferred.",
      "No transactions are signed or submitted and no sequencer or protocol component is controlled.",
    ],
  };
}
