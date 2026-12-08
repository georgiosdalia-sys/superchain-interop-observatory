
import type {
  BlockRef,
  DependencyEdge,
  BlockNode,
} from "../domain/types.js";

import {
  DependencyGraph,
  getBlockKey,
} from "./dependency-graph.js";

export interface ReorgImpactResult {
  /** Blocks affected directly or through confirmed dependency propagation. */
  impactedBlocks: BlockRef[];

  /** All observed dependencies touching an impacted block. */
  impactedDependencies: DependencyEdge[];

  /** Impacted dependencies with CONFIRMED evidence. */
  confirmedDependencies: DependencyEdge[];

  /** Impacted dependencies without CONFIRMED evidence. */
  uncertainDependencies: DependencyEdge[];

  impactedBlockCount: number;
  impactedDependencyCount: number;
}

/**
 * Analyzes potential reorg impact within the observed graph.
 *
 * Same-chain descendants are included using known parent links.
 * Cross-chain propagation follows only dependencies with CONFIRMED
 * evidence. Other dependencies are reported as uncertain and are
 * never silently treated as confirmed.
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

    if (impacted.has(key)) {
      return;
    }

    impacted.set(key, block);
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

    const descendants = childrenByParent.get(
      parentKey(current.chainId, current.blockHash),
    ) ?? [];

    for (const descendant of descendants) {
      addImpactedBlock(descendant);
    }

    const outgoing = outgoingBySource.get(getBlockKey(current)) ?? [];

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

  const impactedBlocks = [...impacted.values()];

  return {
    impactedBlocks,
    impactedDependencies,
    confirmedDependencies,
    uncertainDependencies,
    impactedBlockCount: impactedBlocks.length,
    impactedDependencyCount: impactedDependencies.length,
  };
}
