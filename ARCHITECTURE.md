Superchain Interop Observatory

System Architecture

Document: ARCHITECTURE.md
Project: Superchain Interop Observatory (SIO)
Version: 0.1.0
Status: Initial Architecture Specification

---

1. Architectural Vision

The Superchain Interop Observatory (SIO) is an independent, read-only observability and analysis system for native OP Stack interoperability.

Its primary responsibility is to reconstruct cross-chain dependencies, evaluate their observable safety characteristics, analyze potential reorganization impact, and produce reproducible evidence-based reports.

SIO operates outside the protocol's consensus and execution-critical components.

It observes and analyzes. It does not participate in message execution or consensus decisions.

2. System Boundaries

SIO is designed as an external analysis platform.

Included responsibilities

- Multi-chain observation.
- Block and message evidence collection.
- Cross-chain dependency graph construction.
- Safety-view analysis.
- Reorganization impact simulation.
- Endpoint consistency analysis.
- Deterministic incident replay.
- Evidence generation and reporting.

Explicit exclusions

- Transaction signing.
- Transaction submission.
- Bridge operation.
- Consensus participation.
- Sequencer operation.
- Replacement of the OP Stack Supervisor.
- Independent claims of protocol finality.
- Unverified cryptographic proof generation.

3. High-Level Architecture

The system consists of five logical layers.

Layer 1: Multi-Chain Data Ingestion

Responsibilities:

- Connect to configured OP Stack RPC endpoints.
- Identify chain IDs and network configuration.
- Retrieve block headers and relevant logs.
- Collect message-related observations.
- Track endpoint availability and disagreement.
- Preserve source provenance and timestamps.

Every observation must retain its origin and collection context.

An unavailable endpoint must not silently produce a successful observation.

Layer 2: Dependency Graph Engine

The graph engine models relationships between blocks and cross-chain messages.

Core entities:

- Chain
- Block
- Message
- Dependency Edge
- Observation
- Safety View

Graph relationships include:

- Parent-child block relationships.
- Cross-chain message dependencies.
- Derived downstream dependencies.

The engine must support:

- Directed graph construction.
- Dependency traversal.
- Descendant identification.
- Strongly connected component detection.
- Reorganization impact calculation.

Graph calculations must be deterministic for identical inputs.

Layer 3: Safety Analysis Engine

This layer evaluates dependency relationships against explicitly defined safety views.

The initial analytical labels are:

- UNSAFE
- CROSS_UNSAFE
- SAFE
- FINALIZED
- UNKNOWN

These labels must be interpreted according to the applicable OP Stack specification and network configuration.

They must not be inferred solely from RPC endpoint agreement.

The engine must distinguish:

- Observed safety information.
- Derived analytical eligibility.
- Missing evidence.
- Conflicting observations.

UNKNOWN is a valid result, not an error to be hidden.

Layer 4: Incident and Risk Intelligence

This layer analyzes abnormal or potentially dangerous conditions.

Initial analytical capabilities:

- Reorganization impact analysis.
- Cross-chain dependency propagation.
- Conflicting RPC observations.
- Missing or delayed message evidence.
- Dependency graph inconsistencies.
- Incident reconstruction.

Every risk result must include its underlying evidence and limitations.

Layer 5: Operator Evidence and Reporting

The reporting layer exposes the results of the analysis.

Planned outputs:

- Dependency graph reports.
- Safety-state summaries.
- Reorganization impact reports.
- Endpoint disagreement reports.
- Incident replay records.
- Evidence completeness summaries.

Reports must distinguish raw observations from derived conclusions.

4. Core Domain Model

Chain

Represents an observed OP Stack chain.

Important fields:

- chainId
- networkName
- rpcEndpoints
- configurationVersion
- observationStatus

Block

Represents an observed block.

Important fields:

- chainId
- blockNumber
- blockHash
- parentHash
- timestamp
- observedSafetyStatus
- observationSources

Message

Represents a cross-chain message relationship.

Important fields:

- sourceChainId
- destinationChainId
- sourceBlockNumber
- sourceBlockHash
- transactionHash
- logIndex
- messageIdentifier
- payloadHash
- observationStatus

Dependency Edge

Represents a relationship between two graph vertices.

Important fields:

- sourceVertex
- destinationVertex
- dependencyType
- evidenceReference
- validationStatus

Observation

Represents a piece of collected evidence.

Important fields:

- sourceEndpoint
- observationTimestamp
- chainId
- blockReference
- evidenceType
- evidencePayload
- collectionStatus

5. Dependency Graph Semantics

The graph must represent both intra-chain and inter-chain dependencies.

Vertices represent blocks.

Edges represent relationships between blocks.

The graph engine must account for:

- Parent block dependencies.
- Cross-chain message dependencies.
- Dependency cycles.
- Missing dependencies.
- Non-canonical or conflicting observations.

Strongly connected components must be handled explicitly.

A cycle must not cause uncontrolled recursive evaluation or an unsupported safety conclusion.

The graph engine must preserve enough information to explain why a particular vertex depends on another vertex.

6. Reorganization Impact Model

The reorganization analysis module identifies the potential downstream impact of a changed source block.

Initial process:

1. Identify the affected source block.
2. Locate its outgoing dependency relationships.
3. Traverse dependent graph vertices.
4. Calculate the downstream impact set.
5. Identify affected chains.
6. Record the evidence used.
7. Produce a deterministic impact report.

The result represents analytical impact, not a prediction that a reorganization will occur.

Incomplete graph information must produce an explicit incomplete-impact result.

7. Data Integrity and Evidence

Every derived result must be traceable to its input observations.

The system must preserve:

- Original observation references.
- RPC endpoint identity.
- Block identifiers.
- Collection timestamps.
- Validation results.
- Analysis version.
- Applicable configuration.

Evidence must not be silently overwritten.

Conflicting observations must remain distinguishable.

8. Proposed Technology Stack

Initial technology choices:

- TypeScript for application and domain logic.
- Node.js for execution.
- Viem for Ethereum-compatible RPC interaction.
- PostgreSQL for persistent observations and analysis records.
- Vitest for automated testing.
- Supersim or another controlled OP Stack test environment for later integration testing.

Technology choices remain subject to validation during implementation.

9. Testing Strategy

Testing must cover:

Unit Testing

- Graph construction.
- Dependency traversal.
- Strongly connected components.
- Safety-state resolution.
- Reorganization impact calculations.

Integration Testing

- RPC observation collection.
- Block and log matching.
- Endpoint disagreement.
- Evidence persistence.

Deterministic Replay Testing

Identical recorded inputs must produce identical analytical outputs.

Performance Testing

Measure:

- Graph construction throughput.
- Dependency traversal latency.
- Memory consumption.
- Reorganization analysis performance.
- Scaling behavior with increasing graph size.

No performance claim should be published without reproducible measurements.

10. Security and Operational Principles

SIO must follow these principles:

- Read-only RPC interaction.
- No private keys.
- No signing functionality.
- No transaction submission.
- Explicit endpoint configuration.
- Input validation.
- Evidence provenance.
- Conservative uncertainty handling.
- Reproducible analysis.

RPC responses are observations and must not automatically be treated as authoritative protocol truth.

11. Implementation Milestones

M0: Architecture Foundation

Domain model, architecture, threat model, and invariants.

M1: Dependency Graph Core

Graph structures, traversal, cycle handling, and synthetic test fixtures.

M2: Evidence Collection

RPC integration, block observations, and message evidence validation.

M3: Reorganization Analysis

Dependency propagation and deterministic impact reports.

M4: Safety and Incident Intelligence

Safety-view analysis, incident reconstruction, and evidence reporting.

M5: Validation and Benchmarking

Controlled environment testing, performance measurements, and documented limitations.

---

12. Architectural Acceptance Criteria

The initial architecture is considered established when:

- Core domain entities are explicitly defined.
- Graph relationships are deterministic.
- Unknown and incomplete evidence are represented explicitly.
- Reorganization analysis is explainable.
- Observations are traceable to their sources.
- The system remains strictly read-only.
- Protocol responsibilities remain outside SIO.

End of Architecture Specification.