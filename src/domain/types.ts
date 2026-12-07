/**
 * Core domain types for Superchain Interop Observatory.
 *
 * These types describe observed data. They do not establish protocol
 * validity, canonicality, safety, or finality.
 */

/**
 * Chain identifiers are represented as decimal strings to avoid
 * JavaScript number precision limitations.
 */
export type ChainId = string;

/** Block number represented internally as bigint. */
export type BlockNumber = bigint;

/** Hexadecimal block hash. */
export type BlockHash = `0x${string}`;

/** Hexadecimal transaction hash. */
export type TransactionHash = `0x${string}`;

/** Hexadecimal address. */
export type Address = `0x${string}`;

/** Reference to an OP Stack chain. */
export interface ChainRef {
  chainId: ChainId;
}

/** Unique reference to a block on a specific chain. */
export interface BlockRef {
  chainId: ChainId;
  blockNumber: BlockNumber;
  blockHash: BlockHash;
}

/** Observed block information. */
export interface BlockNode extends BlockRef {
  parentHash: BlockHash;
  timestamp: number;
}

/**
 * OP Stack cross-chain message identifier.
 *
 * Field names follow the protocol concepts:
 * origin, block number, log index, timestamp and chain ID.
 */
export interface MessageIdentifier {
  origin: Address;
  blockNumber: BlockNumber;
  logIndex: number;
  timestamp: number;
  chainId: ChainId;
}

/** Serialized message payload: log topics and data. */
export interface MessagePayload {
  topics: readonly `0x${string}`[];
  data: `0x${string}`;
}

/** Explicit status of the available evidence. */
export type EvidenceStatus =
  | "CONFIRMED"
  | "INCOMPLETE"
  | "CONFLICTING"
  | "UNKNOWN";

/** Observed canonicality, not an independent protocol verdict. */
export type Canonicality =
  | "CANONICAL"
  | "NON_CANONICAL"
  | "UNKNOWN";

/** Evidence associated with an observed message. */
export interface MessageObservation {
  identifier: MessageIdentifier;
  payload: MessagePayload;
  sourceBlock: BlockRef;
  transactionHash: TransactionHash;
  logIndex: number;
  evidenceStatus: EvidenceStatus;
  canonicality: Canonicality;
}

/** Origin of a dependency relationship. */
export type DependencyOrigin = "MESSAGE_RELAY";

/**
 * Directed dependency from a source block to a block that
 * executes or relays a cross-chain message.
 */
export interface DependencyEdge {
  source: BlockRef;
  dependent: BlockRef;
  messageIdentifier: MessageIdentifier;
  origin: DependencyOrigin;
  evidenceStatus: EvidenceStatus;
}

/** A snapshot of observed graph data. */
export interface DependencyGraphSnapshot {
  blocks: readonly BlockNode[];
  dependencies: readonly DependencyEdge[];
}