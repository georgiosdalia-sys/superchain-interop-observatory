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
  impactedBlocks: BlockRef[];
  impactedDependencies: DependencyEdge[];
  confirmedDependencies: DependencyEdge[];
  uncertainDependencies: DependencyEdge[];
  unregisteredReorgedBlocks: BlockRef[];
  missingDependencyBlocks: BlockRef[];
  missingParentReferences: MissingParentReference[];
  uncertaintyReasons: ReorgUncertaintyReason[];
  analysisStatus: ReorgAnalysisStatus;
  impactedBlockCount: number;
  impactedDependencyCount: number;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareBlocks(a: BlockRef, b: BlockRef): number {
  return compareText(getBlockKey(a), getBlockKey(b));
}

function compareDependencies(
  a: DependencyEdge,
  b: DependencyEdge,
): number {
  return (
    compareBlocks(a.source, b.source) ||
    compareBlocks(a.dependent, b.dependent) ||
    compareText(a.messageIdentifier.origin.toLowerCase(), b.messageIdentifier.origin.toLowerCase()) ||
    compareText(a.messageIdentifier.chainId, b.messageIdentifier.chainId) ||
    (a.messageIdentifier.blockNumber < b.messageIdentifier.blockNumber ? -1 : a.messageIdentifier.blockNumber > b.messageIdentifier.blockNumber ? 1 : 0) ||
    a.messageIdentifier.logIndex - b.messageIdentifier.logIndex ||
    a.messageIdentifier.timestamp - b.messageIdentifier.timestamp ||
    compareText(a.evidenceStatus, b.evidenceStatus)
  );
}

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
    snapshot.blocks.map(getBlockKey),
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

  for (const block of [...reorgedBlocks].sort(compareBlocks)) {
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

    for (const descendant of [...descendants].sort(compareBlocks)) {
      addImpactedBlock(descendant);
    }

    const outgoing =
      outgoingBySource.get(getBlockKey(current)) ?? [];

    for (const edge of [...outgoing].sort(compareDependencies)) {
      if (edge.evidenceStatus === "CONFIRMED") {
        addImpactedBlock(edge.dependent);
      }
    }
  }

  const impactedKeys = new Set(impacted.keys());

  const impactedDependencies = snapshot.dependencies
    .filter(
      (edge) =>
        impactedKeys.has(getBlockKey(edge.source)) ||
        impactedKeys.has(getBlockKey(edge.dependent)),
    )
    .sort(compareDependencies);

  const confirmedDependencies = impactedDependencies.filter(
    (edge) => edge.evidenceStatus === "CONFIRMED",
  );

  const uncertainDependencies = impactedDependencies.filter(
    (edge) => edge.evidenceStatus !== "CONFIRMED",
  );

  const unregisteredReorgedBlocks = [
    ...new Map(
      reorgedBlocks
        .filter((block) => !registeredBlockKeys.has(getBlockKey(block)))
        .map((block) => [getBlockKey(block), { ...block }]),
    ).values(),
  ].sort(compareBlocks);

  const impactedDependencyKeys = new Set(
    impactedDependencies
      .flatMap((edge) => [
        getBlockKey(edge.source),
        getBlockKey(edge.dependent),
      ]),
  );

  const missingDependencyBlocks = graph
    .getMissingDependencyBlocks()
    .filter((block) => impactedDependencyKeys.has(getBlockKey(block)))
    .sort(compareBlocks);

  const missingParentReferences = graph
    .getMissingParentReferences()
    .filter((reference) =>
      impactedKeys.has(getBlockKey(reference.child)),
    )
    .sort((a, b) => compareBlocks(a.child, b.child));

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

  const impactedBlocks = [...impacted.values()].sort(compareBlocks);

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
