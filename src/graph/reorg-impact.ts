import type {
  BlockRef,
  DependencyEdge,
} from "../domain/types.js";

import {
  DependencyGraph,
  getBlockKey,
} from "./dependency-graph.js";

export interface ReorgImpactResult {
  /** Blocks affected directly or through dependency propagation. */
  impactedBlocks: BlockRef[];

  /** Dependencies with at least one affected endpoint. */
  impactedDependencies: DependencyEdge[];

  /** Number of blocks affected. */
  impactedBlockCount: number;

  /** Number of dependencies affected. */
  impactedDependencyCount: number;
}

/**
 * Analyzes the potential impact of a reorg.
 *
 * Starting from the supplied block references, the analysis:
 * 1. Includes known descendants on the same chain.
 * 2. Follows outgoing cross-chain dependencies.
 * 3. Repeats the process for newly affected blocks.
 *
 * This is an analytical impact assessment only.
 * It does not establish protocol safety, canonicality or finality.
 */
export function analyzeReorgImpact(
  graph: DependencyGraph,
  reorgedBlocks: readonly BlockRef[],
): ReorgImpactResult {
  const snapshot = graph.snapshot();

  const impacted = new Map<string, BlockRef>();
  const queue: BlockRef[] = [];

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

    const currentKey = getBlockKey(current);

    // Include known descendants on the same chain.
    for (const candidate of snapshot.blocks) {
      if (
        candidate.chainId === current.chainId &&
        candidate.parentHash.toLowerCase() ===
          current.blockHash.toLowerCase()
      ) {
        addImpactedBlock(candidate);
      }
    }

    // Propagate impact through outgoing cross-chain dependencies.
    for (const edge of snapshot.dependencies) {
      if (getBlockKey(edge.source) === currentKey) {
        addImpactedBlock(edge.dependent);
      }
    }
  }

  const impactedKeys = new Set(impacted.keys());

  // Include dependencies touching any impacted block.
  const impactedDependencies = snapshot.dependencies.filter(
    (edge) =>
      impactedKeys.has(getBlockKey(edge.source)) ||
      impactedKeys.has(getBlockKey(edge.dependent)),
  );

  const impactedBlocks = [...impacted.values()];

  return {
    impactedBlocks,
    impactedDependencies,
    impactedBlockCount: impactedBlocks.length,
    impactedDependencyCount: impactedDependencies.length,
  };
}