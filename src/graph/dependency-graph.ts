
import type {
  BlockNode,
  BlockRef,
  DependencyEdge,
  DependencyGraphSnapshot,
  EvidenceStatus,
} from "../domain/types.js";

/**
 * Creates a stable key for identifying a block.
 */
export function getBlockKey(block: BlockRef): string {
  return [
    block.chainId,
    block.blockNumber.toString(),
    block.blockHash.toLowerCase(),
  ].join(":");
}

/**
 * Creates a stable key for identifying a dependency edge.
 */
export function getDependencyKey(edge: DependencyEdge): string {
  return [
    getBlockKey(edge.source),
    getBlockKey(edge.dependent),
    edge.messageIdentifier.origin.toLowerCase(),
    edge.messageIdentifier.chainId,
    edge.messageIdentifier.blockNumber.toString(),
    edge.messageIdentifier.logIndex.toString(),
    edge.messageIdentifier.timestamp.toString(),
    edge.evidenceStatus,
  ].join("|");
}

function cloneBlock(block: BlockNode): BlockNode {
  return { ...block };
}

function cloneDependency(edge: DependencyEdge): DependencyEdge {
  return {
    ...edge,
    source: { ...edge.source },
    dependent: { ...edge.dependent },
    messageIdentifier: { ...edge.messageIdentifier },
  };
}

/**
 * In-memory dependency graph.
 *
 * This graph stores observations only.
 * It does not determine protocol safety or finality.
 */
export class DependencyGraph {
  private readonly blocks = new Map<string, BlockNode>();
  private readonly dependencies = new Map<string, DependencyEdge>();

  /**
   * Adds or replaces an observed block.
   */
  addBlock(block: BlockNode): void {
    this.blocks.set(getBlockKey(block), cloneBlock(block));
  }

  /**
   * Adds or replaces an observed dependency.
   */
  addDependency(edge: DependencyEdge): void {
    this.dependencies.set(getDependencyKey(edge), cloneDependency(edge));
  }

  /**
   * Returns a block by its reference.
   */
  getBlock(ref: BlockRef): BlockNode | undefined {
    const block = this.blocks.get(getBlockKey(ref));
    return block === undefined ? undefined : cloneBlock(block);
  }

  /**
   * Returns all stored blocks.
   */
  getBlocks(): BlockNode[] {
    return [...this.blocks.values()].map(cloneBlock);
  }

  /**
   * Returns all stored dependency edges.
   */
  getDependencies(): DependencyEdge[] {
    return [...this.dependencies.values()].map(cloneDependency);
  }

  /**
   * Returns dependencies originating from a specific block.
   */
  getOutgoingDependencies(ref: BlockRef): DependencyEdge[] {
    const key = getBlockKey(ref);

    return [...this.dependencies.values()]
      .filter((edge) => getBlockKey(edge.source) === key)
      .map(cloneDependency);
  }

  /**
   * Returns dependencies pointing to a specific block.
   */
  getIncomingDependencies(ref: BlockRef): DependencyEdge[] {
    const key = getBlockKey(ref);

    return [...this.dependencies.values()]
      .filter((edge) => getBlockKey(edge.dependent) === key)
      .map(cloneDependency);
  }
  /**
   * Returns unique dependency endpoint blocks that are not present
   * in the graph, in deterministic first-seen order.
   */
  getMissingDependencyBlocks(): BlockRef[] {
    const missing = new Map<string, BlockRef>();

    for (const edge of this.dependencies.values()) {
      const sourceKey = getBlockKey(edge.source);

      if (!this.blocks.has(sourceKey)) {
        missing.set(sourceKey, { ...edge.source });
      }

      const dependentKey = getBlockKey(edge.dependent);

      if (!this.blocks.has(dependentKey)) {
        missing.set(dependentKey, { ...edge.dependent });
      }
    }

    return [...missing.values()];
  }
  /**
   * Returns a snapshot of the current graph.
   */
  snapshot(): DependencyGraphSnapshot {
    return {
      blocks: this.getBlocks(),
      dependencies: this.getDependencies(),
    };
  }

  /**
   * Removes all stored graph observations.
   */
  clear(): void {
    this.blocks.clear();
    this.dependencies.clear();
  }

  /**
   * Returns the number of stored blocks and dependencies.
   */
  getStats(): {
    blockCount: number;
    dependencyCount: number;
  } {
    return {
      blockCount: this.blocks.size,
      dependencyCount: this.dependencies.size,
    };
  }
}

/**
 * Checks whether an evidence status is sufficiently complete
 * for inclusion in a filtered analytical view.
 *
 * This is not a protocol safety determination.
 */
export function hasCompleteEvidence(
  status: EvidenceStatus,
): boolean {
  return status === "CONFIRMED";
}
