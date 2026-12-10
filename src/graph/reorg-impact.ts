import type {
  BlockRef,
  DependencyEdge,
  BlockNode,
} from "../domain/types.js";

import {
  DependencyGraph,
  getBlockKey,
  type MissingParentReference,
} from "./dependency-graph.js";

export type ReorgAnalysisStatus = "COMPLETE" | "INCOMPLETE";

export type ReorgUncertaintyReason =
  | "UNREGISTERED_REORGED_BLOCK"
  | "MISSING_DEPENDENCY_BLOCK"
  | "MISSING_PARENT_REFERENCE"
  | "UNCERTAIN_DEPENDENCY_EVIDENCE";

export interface ReorgImpactResult {
  /** Blocks affected directly or through confirmed propagation. */
  impactedBlocks: BlockRef[];

  /** All observed dependencies touching an impacted block. */
  impactedDependencies: DependencyEdge[];

  /** Impacted dependencies with CONFIRMED evidence. */
  confirmedDependencies: DependencyEdge[];

  /** Impacted dependencies without CONFIRMED evidence. */
  uncertainDependencies: DependencyEdge[];

  /** Reorg input blocks not registered in the graph. */
  unregisteredReorgedBlocks: BlockRef[];

  /** Missing dependency endpoints relevant to impacted dependencies. */
  missingDependencyBlocks: BlockRef[];

  /** Missing parent references for impacted blocks. */
  missingParentReferences: MissingParentReference[];

  /** Explicit reasons why the analysis may be incomplete. */
  uncertaintyReasons: ReorgUncertaintyReason[];

  /** Completeness of the supplied graph evidence for this analysis. */
  analysisStatus: ReorgAnalysisStatus;

  impactedBlockCount: number;
  impactedDependencyCount: number;
}

/**
 * Analyzes potential reorg impact within the observed graph.
 *
 * Same-chain descendants are included using known parent links.
 * Cross-chain propagation follows only dependencies with CONFIRMED
 * evidence. Other dependencies are reported as uncertain.
 *
 * Missing graph evidence is surfaced explicitly.
 *
 * This analysis does not establish protocol safety, canonicality,
 * validity or finality. Results are limited to the supplied graph.
 */
export function analyzeReorgImpact(
  graph: DependencyGraph,
  reorgedBlocks: readonly BlockRef[],
): ReorgImpactResult {
  const snapshot = graph.snapshot();

  const impacted = new Map<string, BlockRef>();
  const queue: BlockRef[] = [];

  const childrenByParent = new Map<string, BlockNode[]>();
  const outgoingBySource = new Map<string, DependencyEdge[]>();

  const registeredBlockKeys = new Set(
    snapshot.blocks.map((block) => getBlockKey(block)),
  );

  function parentKey(chainId: string, parentHash: string): string {
    return `${chainId}:${parentHash.toLowerCase()}`;
  }

  function addToIndex<T>(
    index: Map<string, T[]>,
    key: string,
    value: T,
  ): void {
    const values = index.get(key);

    if (values === undefined) {
      index.set(key, [value]);
    } else {
      values.push(value);
    }
  }

  for (const block of snapshot.blocks) {
    addToIndex(
      childrenByParent,
      parentKey(block.chainId, block.parentHash),
      block,
    );
  }

  for (const edge of snapshot.dependencies) {
    addToIndex(
      outgoingBySource,
      getBlockKey(edge.source),
      edge,
    );
  }

  function addImpactedBlock(block: BlockRef): void {
    const key = getBlockKey(block);

    if (impacted.has(key)) return;

    impacted.set(key, { ...block });
    queue.push(block);
  }

  for (const block of reorgedBlocks) {
    addImpactedBlock(block);
  }

  let queueIndex = 0;

  while (queueIndex < queue.length) {
    const current = queue[queueIndex];

    if (current === undefined) {
      throw new Error("Reorg impact queue invariant violated");
    }

    queueIndex += 1;

    const descendants =
      childrenByParent.get(
        parentKey(current.chainId, current.blockHash),
      ) ?? [];

    for (const descendant of descendants) {
      addImpactedBlock(descendant);
    }

    const outgoing =
      outgoingBySource.get(getBlockKey(current)) ?? [];

    for (const edge of outgoing) {
      if (edge.evidenceStatus === "CONFIRMED") {
        addImpactedBlock(edge.dependent);
      }
    }
  }

  const impactedKeys = new Set(impacted.keys());

  const impactedDependencies = snapshot.dependencies.filter(
    (edge) =>
      impactedKeys.has(getBlockKey(edge.source)) ||
      impactedKeys.has(getBlockKey(edge.dependent)),
  );

  const confirmedDependencies = impactedDependencies.filter(
    (edge) => edge.evidenceStatus === "CONFIRMED",
  );

  const uncertainDependencies = impactedDependencies.filter(
    (edge) => edge.evidenceStatus !== "CONFIRMED",
  );

  const unregisteredReorgedBlocks = reorgedBlocks
    .filter((block) => !registeredBlockKeys.has(getBlockKey(block)))
    .map((block) => ({ ...block }));

  const impactedDependencyKeys = new Set(
    impactedDependencies.map((edge) => [
      getBlockKey(edge.source),
      getBlockKey(edge.dependent),
    ]).flat(),
  );

  const missingDependencyBlocks = graph
    .getMissingDependencyBlocks()
    .filter((block) => impactedDependencyKeys.has(getBlockKey(block)));

  const missingParentReferences = graph
    .getMissingParentReferences()
    .filter((reference) =>
      impactedKeys.has(getBlockKey(reference.child)),
    );

  const uncertaintyReasons = new Set<ReorgUncertaintyReason>();

  if (unregisteredReorgedBlocks.length > 0) {
    uncertaintyReasons.add("UNREGISTERED_REORGED_BLOCK");
  }

  if (missingDependencyBlocks.length > 0) {
    uncertaintyReasons.add("MISSING_DEPENDENCY_BLOCK");
  }

  if (missingParentReferences.length > 0) {
    uncertaintyReasons.add("MISSING_PARENT_REFERENCE");
  }

  if (uncertainDependencies.length > 0) {
    uncertaintyReasons.add("UNCERTAIN_DEPENDENCY_EVIDENCE");
  }

  const impactedBlocks = [...impacted.values()];

  const uncertaintyReasonOrder: ReorgUncertaintyReason[] = [
    "UNREGISTERED_REORGED_BLOCK",
    "MISSING_DEPENDENCY_BLOCK",
    "MISSING_PARENT_REFERENCE",
    "UNCERTAIN_DEPENDENCY_EVIDENCE",
  ];

  const orderedUncertaintyReasons = uncertaintyReasonOrder.filter(
    (reason) => uncertaintyReasons.has(reason),
  );

  return {
    impactedBlocks,
    impactedDependencies,
    confirmedDependencies,
    uncertainDependencies,
    unregisteredReorgedBlocks,
    missingDependencyBlocks,
    missingParentReferences,
    uncertaintyReasons: orderedUncertaintyReasons,
    analysisStatus:
      orderedUncertaintyReasons.length === 0
        ? "COMPLETE"
        : "INCOMPLETE",
    impactedBlockCount: impactedBlocks.length,
    impactedDependencyCount: impactedDependencies.length,
  };
}
