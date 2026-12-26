
import type {
  BlockHash,
  BlockNode,
  BlockRef,
  DependencyEdge,
  DependencyGraphSnapshot,
  EvidenceStatus,
} from "../domain/types.js";

export interface ParentChildRelationship {
  parent: BlockRef;
  child: BlockRef;
}

export interface MissingParentReference {
  chainId: string;
  parentHash: BlockHash;
  child: BlockRef;
}

export function getBlockKey(block: BlockRef): string {
  return [
    block.chainId,
    block.blockNumber.toString(),
    block.blockHash.toLowerCase(),
  ].join(":");
}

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

function isZeroHash(value: BlockHash): boolean {
  return /^0x0{64}$/i.test(value);
}

export class DependencyGraph {
  private readonly blocks = new Map<string, BlockNode>();
  private readonly dependencies = new Map<string, DependencyEdge>();
  private readonly outgoingDependencies = new Map<string, Map<string, DependencyEdge>>();
  private readonly incomingDependencies = new Map<string, Map<string, DependencyEdge>>();

  addBlock(block: BlockNode): void {
    this.blocks.set(getBlockKey(block), cloneBlock(block));
  }

  addDependency(edge: DependencyEdge): void {
    const key = getDependencyKey(edge);
    const cloned = cloneDependency(edge);
    this.dependencies.set(key, cloned);

    const sourceKey = getBlockKey(edge.source);
    const outgoing = this.outgoingDependencies.get(sourceKey) ?? new Map<string, DependencyEdge>();
    outgoing.set(key, cloned);
    this.outgoingDependencies.set(sourceKey, outgoing);

    const dependentKey = getBlockKey(edge.dependent);
    const incoming = this.incomingDependencies.get(dependentKey) ?? new Map<string, DependencyEdge>();
    incoming.set(key, cloned);
    this.incomingDependencies.set(dependentKey, incoming);
  }

  getBlock(ref: BlockRef): BlockNode | undefined {
    const block = this.blocks.get(getBlockKey(ref));
    return block === undefined ? undefined : cloneBlock(block);
  }

  getBlocks(): BlockNode[] {
    return [...this.blocks.values()].map(cloneBlock);
  }

  getDependencies(): DependencyEdge[] {
    return [...this.dependencies.values()].map(cloneDependency);
  }

  getOutgoingDependencies(ref: BlockRef): DependencyEdge[] {
    return [...(this.outgoingDependencies.get(getBlockKey(ref))?.values() ?? [])]
      .sort((a, b) => getDependencyKey(a).localeCompare(getDependencyKey(b)))
      .map(cloneDependency);
  }

  getIncomingDependencies(ref: BlockRef): DependencyEdge[] {
    return [...(this.incomingDependencies.get(getBlockKey(ref))?.values() ?? [])]
      .sort((a, b) => getDependencyKey(a).localeCompare(getDependencyKey(b)))
      .map(cloneDependency);
  }

  getReachableBlocks(start: BlockRef): BlockRef[] {
    const visited = new Map<string, BlockRef>();
    const queue: BlockRef[] = [{ ...start }];
    visited.set(getBlockKey(start), { ...start });

    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index];
      if (current === undefined) continue;

      for (const edge of this.getOutgoingDependencies(current)) {
        const key = getBlockKey(edge.dependent);
        if (visited.has(key)) continue;
        const dependent = { ...edge.dependent };
        visited.set(key, dependent);
        queue.push(dependent);
      }
    }

    return [...visited.values()].sort((a, b) =>
      getBlockKey(a).localeCompare(getBlockKey(b)),
    );
  }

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

    return [...missing.values()].sort((a, b) =>
      getBlockKey(a).localeCompare(getBlockKey(b)),
    );
  }

  getParentChildRelationships(): ParentChildRelationship[] {
    const blocksByChainAndHash = new Map<string, BlockNode>();

    for (const block of this.blocks.values()) {
      blocksByChainAndHash.set(
        `${block.chainId}:${block.blockHash.toLowerCase()}`,
        block,
      );
    }

    const relationships: ParentChildRelationship[] = [];

    for (const child of this.blocks.values()) {
      if (isZeroHash(child.parentHash)) continue;

      const parent = blocksByChainAndHash.get(
        `${child.chainId}:${child.parentHash.toLowerCase()}`,
      );

      if (parent !== undefined) {
        relationships.push({
          parent: {
            chainId: parent.chainId,
            blockNumber: parent.blockNumber,
            blockHash: parent.blockHash,
          },
          child: {
            chainId: child.chainId,
            blockNumber: child.blockNumber,
            blockHash: child.blockHash,
          },
        });
      }
    }

    return relationships.sort((a, b) =>
      `${getBlockKey(a.parent)}|${getBlockKey(a.child)}`.localeCompare(
        `${getBlockKey(b.parent)}|${getBlockKey(b.child)}`,
      ),
    );
  }

  getMissingParentReferences(): MissingParentReference[] {
    const knownParents = new Set<string>();

    for (const block of this.blocks.values()) {
      knownParents.add(
        `${block.chainId}:${block.blockHash.toLowerCase()}`,
      );
    }

    const missing: MissingParentReference[] = [];

    for (const child of this.blocks.values()) {
      if (isZeroHash(child.parentHash)) continue;

      const key = `${child.chainId}:${child.parentHash.toLowerCase()}`;

      if (!knownParents.has(key)) {
        missing.push({
          chainId: child.chainId,
          parentHash: child.parentHash,
          child: {
            chainId: child.chainId,
            blockNumber: child.blockNumber,
            blockHash: child.blockHash,
          },
        });
      }
    }

    return missing.sort((a, b) =>
      `${a.chainId}:${a.parentHash.toLowerCase()}|${getBlockKey(a.child)}`.localeCompare(
        `${b.chainId}:${b.parentHash.toLowerCase()}|${getBlockKey(b.child)}`,
      ),
    );
  }

  getStronglyConnectedComponents(): BlockRef[][] {
    const nodes = new Map<string, BlockRef>();
    const adjacency = new Map<string, Set<string>>();
    const reverse = new Map<string, Set<string>>();

    const addNode = (ref: BlockRef): string => {
      const key = getBlockKey(ref);
      nodes.set(key, { ...ref });
      if (!adjacency.has(key)) adjacency.set(key, new Set());
      if (!reverse.has(key)) reverse.set(key, new Set());
      return key;
    };

    for (const block of this.blocks.values()) addNode(block);

    for (const edge of this.dependencies.values()) {
      const source = addNode(edge.source);
      const dependent = addNode(edge.dependent);
      adjacency.get(source)!.add(dependent);
      reverse.get(dependent)!.add(source);
    }

    const keys = [...nodes.keys()].sort();
    const visited = new Set<string>();
    const order: string[] = [];

    for (const start of keys) {
      if (visited.has(start)) continue;

      const stack: { key: string; neighbors: string[]; index: number }[] = [
        {
          key: start,
          neighbors: [...(adjacency.get(start) ?? [])].sort(),
          index: 0,
        },
      ];

      visited.add(start);

      while (stack.length > 0) {
        const current = stack[stack.length - 1]!;

        if (current.index < current.neighbors.length) {
          const next = current.neighbors[current.index++]!;
          if (!visited.has(next)) {
            visited.add(next);
            stack.push({
              key: next,
              neighbors: [...(adjacency.get(next) ?? [])].sort(),
              index: 0,
            });
          }
        } else {
          order.push(current.key);
          stack.pop();
        }
      }
    }

    visited.clear();
    const components: BlockRef[][] = [];

    for (const start of order.reverse()) {
      if (visited.has(start)) continue;

      const component: BlockRef[] = [];
      const stack = [start];
      visited.add(start);

      while (stack.length > 0) {
        const current = stack.pop()!;
        component.push({ ...nodes.get(current)! });

        const neighbors = [...(reverse.get(current) ?? [])].sort().reverse();

        for (const next of neighbors) {
          if (!visited.has(next)) {
            visited.add(next);
            stack.push(next);
          }
        }
      }

      component.sort((a, b) =>
        getBlockKey(a).localeCompare(getBlockKey(b)),
      );
      components.push(component);
    }

    return components.sort((a, b) =>
      getBlockKey(a[0]!).localeCompare(getBlockKey(b[0]!)),
    );
  }

  snapshot(): DependencyGraphSnapshot {
    return {
      blocks: this.getBlocks(),
      dependencies: this.getDependencies(),
    };
  }

  clear(): void {
    this.blocks.clear();
    this.dependencies.clear();
    this.outgoingDependencies.clear();
    this.incomingDependencies.clear();
  }

  getStats(): {
    blockCount: number;
    dependencyCount: number;
    parentChildRelationshipCount: number;
    missingParentReferenceCount: number;
  } {
    return {
      blockCount: this.blocks.size,
      dependencyCount: this.dependencies.size,
      parentChildRelationshipCount: this.getParentChildRelationships().length,
      missingParentReferenceCount: this.getMissingParentReferences().length,
    };
  }
}

export function hasCompleteEvidence(
  status: EvidenceStatus,
): boolean {
  return status === "CONFIRMED";
}
