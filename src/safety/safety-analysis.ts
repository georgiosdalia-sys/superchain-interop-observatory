import type { BlockRef, Canonicality, EvidenceStatus } from "../domain/types.js";
import { DependencyGraph, getBlockKey } from "../graph/dependency-graph.js";

export type ProtocolSafetyLabel =
  | "unsafe" | "cross-unsafe" | "local-safe" | "safe" | "finalized";

export type SafetyView = "cross-unsafe" | "safe" | "finalized";
export type SafetyState = "SUPPORTED" | "UNSAFE" | "UNKNOWN" | "INCONCLUSIVE" | "INVALID";

export interface SafetyObservation {
  block: BlockRef;
  label: ProtocolSafetyLabel;
  source: string;
  observedAt: string;
  evidenceStatus: EvidenceStatus;
  canonicality: Canonicality;
}

export interface SafetyIncident {
  type: string;
  block: BlockRef;
  relatedBlock?: BlockRef;
  evidence: string[];
}

export interface BlockSafetyResult {
  block: BlockRef;
  state: SafetyState;
  labels: ProtocolSafetyLabel[];
  reasons: string[];
  evidence: string[];
}

export interface SafetyReport {
  view: SafetyView;
  state: SafetyState;
  blocks: BlockSafetyResult[];
  incidents: SafetyIncident[];
  assumptions: string[];
  limitations: string[];
}

function accepts(label: ProtocolSafetyLabel, view: SafetyView): boolean {
  if (view === "cross-unsafe")
    return ["cross-unsafe", "safe", "finalized"].includes(label);
  if (view === "safe") return label === "safe" || label === "finalized";
  return label === "finalized";
}

function sorted(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function setDerivedState(
  result: BlockSafetyResult,
  state: SafetyState,
  reason: string,
): boolean {
  if (result.state !== "SUPPORTED") return false;
  result.state = state;
  result.reasons.push(reason);
  return true;
}

export function analyzeSafety(
  graph: DependencyGraph,
  observations: readonly SafetyObservation[],
  view: SafetyView,
): SafetyReport {
  const refs = new Map<string, BlockRef>();
  const byBlock = new Map<string, SafetyObservation[]>();
  const incidents: SafetyIncident[] = [];
  const dependencies = graph.getDependencies().sort((a, b) =>
    `${getBlockKey(a.source)}|${getBlockKey(a.dependent)}`.localeCompare(
      `${getBlockKey(b.source)}|${getBlockKey(b.dependent)}`,
    ),
  );

  for (const block of graph.getBlocks()) refs.set(getBlockKey(block), block);
  for (const missing of graph.getMissingDependencyBlocks())
    refs.set(getBlockKey(missing), missing);

  for (const observation of observations) {
    const key = getBlockKey(observation.block);
    refs.set(key, observation.block);
    const list = byBlock.get(key) ?? [];
    list.push(observation);
    byBlock.set(key, list);
  }

  const results: BlockSafetyResult[] = [];
  for (const [key, block] of [...refs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const items = byBlock.get(key) ?? [];
    const labels = sorted(items.map(x => x.label)) as ProtocolSafetyLabel[];
    const evidence = sorted(items.map(x => `${x.source}@${x.observedAt}`));
    const reasons: string[] = [];
    let state: SafetyState = "SUPPORTED";

    if (items.length === 0) {
      state = "UNKNOWN";
      reasons.push("MISSING_SAFETY_OBSERVATION");
      incidents.push({ type: "MISSING_SAFETY_OBSERVATION", block, evidence: [] });
    } else if (labels.length > 1 || items.some(x => Number.isNaN(Date.parse(x.observedAt)))) {
      state = "INCONCLUSIVE";
      reasons.push("CONFLICTING_OR_INVALID_OBSERVATION");
      incidents.push({ type: "OBSERVATION_CONFLICT", block, evidence });
    } else if (items.some(x => x.canonicality === "NON_CANONICAL")) {
      state = "INVALID";
      reasons.push("NON_CANONICAL_BLOCK");
      incidents.push({ type: "NON_CANONICAL_BLOCK", block, evidence });
    } else if (items.some(x => x.evidenceStatus !== "CONFIRMED" || x.canonicality === "UNKNOWN")) {
      state = "UNKNOWN";
      reasons.push("INCOMPLETE_OR_UNKNOWN_EVIDENCE");
    } else if (!accepts(labels[0]!, view)) {
      state = labels[0]! === "unsafe" || labels[0]! === "local-safe" ? "UNSAFE" : "UNKNOWN";
      reasons.push("LABEL_BELOW_VIEW_THRESHOLD");
      incidents.push({ type: "SAFETY_BELOW_THRESHOLD", block, evidence });
    }

    results.push({ block: { ...block }, state, labels, reasons, evidence });
  }

  const resultMap = new Map(results.map(x => [getBlockKey(x.block), x]));
  const known = new Set(graph.getBlocks().map(getBlockKey));

  // Missing endpoints and uncertain edges are explicit uncertainty, never positive support.
  for (const edge of dependencies) {
    const sourceKey = getBlockKey(edge.source);
    const targetKey = getBlockKey(edge.dependent);
    const target = resultMap.get(targetKey);
    if (!known.has(sourceKey) || !known.has(targetKey)) {
      incidents.push({
        type: "MISSING_DEPENDENCY_BLOCK",
        block: edge.dependent,
        relatedBlock: edge.source,
        evidence: [`${sourceKey}->${targetKey}`],
      });
      if (target) setDerivedState(target, "UNKNOWN", "MISSING_DEPENDENCY_BLOCK");
    } else if (edge.evidenceStatus !== "CONFIRMED") {
      incidents.push({
        type: "UNCERTAIN_DEPENDENCY",
        block: edge.dependent,
        relatedBlock: edge.source,
        evidence: [`${sourceKey}->${targetKey}`, edge.evidenceStatus],
      });
      if (target) setDerivedState(target, "UNKNOWN", "UNCERTAIN_DEPENDENCY");
    }
  }

  // Propagate dependency results to a fixed point. This removes edge-order dependence
  // and handles arbitrarily long dependency chains deterministically.
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of dependencies) {
      const source = resultMap.get(getBlockKey(edge.source));
      const target = resultMap.get(getBlockKey(edge.dependent));
      if (!source || !target || source.state === "SUPPORTED") continue;
      const nextState: SafetyState = source.state === "INVALID" ? "INVALID" : "UNKNOWN";
      if (setDerivedState(target, nextState, "DEPENDENCY_NOT_SUPPORTED")) {
        changed = true;
        incidents.push({
          type: "DEPENDENCY_OUTSIDE_VIEW",
          block: edge.dependent,
          relatedBlock: edge.source,
          evidence: [`source-state:${source.state}`],
        });
      }
    }
  }

  // A multi-node SCC or explicit self-loop is reported as unresolved. A cycle is
  // not independently classified as protocol-invalid or protocol-unsafe.
  const selfLoops = new Set(
    dependencies
      .filter(edge => getBlockKey(edge.source) === getBlockKey(edge.dependent))
      .map(edge => getBlockKey(edge.source)),
  );
  for (const component of graph.getStronglyConnectedComponents()) {
    const cyclic = component.length > 1 || selfLoops.has(getBlockKey(component[0]!));
    if (!cyclic) continue;
    incidents.push({
      type: "DEPENDENCY_CYCLE",
      block: component[0]!,
      evidence: component.map(getBlockKey).sort(),
    });
    for (const ref of component) {
      const result = resultMap.get(getBlockKey(ref));
      if (result) setDerivedState(result, "UNKNOWN", "CYCLE_REQUIRES_PROTOCOL_RESOLUTION");
    }
  }

  // Cycle uncertainty can affect downstream dependents too.
  changed = true;
  while (changed) {
    changed = false;
    for (const edge of dependencies) {
      const source = resultMap.get(getBlockKey(edge.source));
      const target = resultMap.get(getBlockKey(edge.dependent));
      if (!source || !target || source.state === "SUPPORTED") continue;
      if (setDerivedState(target, source.state === "INVALID" ? "INVALID" : "UNKNOWN",
        "DEPENDENCY_NOT_SUPPORTED")) changed = true;
    }
  }

  for (const result of results) {
    result.reasons = sorted(result.reasons);
    result.evidence = sorted(result.evidence);
  }
  incidents.sort((a, b) =>
    `${a.type}|${getBlockKey(a.block)}|${a.relatedBlock ? getBlockKey(a.relatedBlock) : ""}`.localeCompare(
      `${b.type}|${getBlockKey(b.block)}|${b.relatedBlock ? getBlockKey(b.relatedBlock) : ""}`,
    ),
  );

  const states = results.map(x => x.state);
  const state: SafetyState =
    states.includes("INVALID") ? "INVALID" :
    states.includes("INCONCLUSIVE") ? "INCONCLUSIVE" :
    states.includes("UNKNOWN") ? "UNKNOWN" :
    states.includes("UNSAFE") ? "UNSAFE" : "SUPPORTED";

  return {
    view, state, blocks: results, incidents,
    assumptions: [
      "Labels are supplied observations, not independently verified protocol facts.",
      "Only confirmed evidence with explicitly canonical blocks can support a view.",
      "local-safe is not equivalent to cross-chain safe.",
      "Dependency propagation is a conservative analytical rule, not an OP Stack protocol verdict.",
    ],
    limitations: [
      "This is not an OP Stack Supervisor or Verifier implementation.",
      "RPC agreement does not prove canonicality or finality.",
      "Message payload matching, dependency-set rules, expiry and data availability are not independently validated.",
      "Cycles are surfaced as uncertainty, not independently resolved.",
    ],
  };
}
