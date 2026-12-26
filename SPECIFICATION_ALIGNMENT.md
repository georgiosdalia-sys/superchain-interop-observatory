# Superchain Interop Observatory

## OP Stack Specification Alignment

**Document:** SPECIFICATION_ALIGNMENT.md  
**Project:** Superchain Interop Observatory (SIO)  
**Version:** 0.1.0  
**Status:** Initial Technical Reference  
**Review requirement:** Revalidate against the official specifications before implementation and after relevant specification changes.

---

## 1. Purpose

This document defines how SIO interprets the official OP Stack interoperability specifications.

Its purpose is to prevent incorrect assumptions about message validity, safety levels, dependency relationships, message expiry, and canonical chain state.

SIO is an independent observer. It does not replace the OP Stack verifier, derivation pipeline, Supervisor, sequencer, or consensus mechanisms.

The specifications are authoritative for protocol behavior. SIO's analytical classifications must not be presented as protocol decisions.

## 2. Authoritative Specification Sources

The following official references form the initial specification baseline:

- Interoperability Overview: https://specs.optimism.io/interop/overview.html
- Messaging: https://specs.optimism.io/interop/messaging.html
- Message Expiry: https://specs.optimism.io/interop/message-expiry.html
- Predeploys: https://specs.optimism.io/interop/predeploys.html
- Derivation: https://specs.optimism.io/interop/derivation.html
- Dependency Set: https://specs.optimism.io/interop/dependency-set.html
- Supervisor: https://specs.optimism.io/interop/supervisor.html
- Verifier: https://specs.optimism.io/interop/verifier.html

Specifications can evolve. Implementation must record the version or review date of the specification assumptions it uses.

## 3. Message Identity

An initiating message is identified through the OP Stack interoperability Identifier.

The documented fields are:

- origin
- blockNumber
- logIndex
- timestamp
- chainID

The identifier must be treated as a structured protocol object, not as an arbitrary transaction hash.

The Supervisor specification also describes a Message containing:

- identifier
- payloadHash

The payload hash is defined using keccak256 over the message-payload bytes.

### SIO Requirements

- [ ] Preserve every identifier field.
- [ ] Preserve the source chain identity.
- [ ] Preserve source block and log references.
- [ ] Preserve the payload hash where available.
- [ ] Do not substitute transaction hashes for message identifiers.
- [ ] Do not claim message validity from identifier existence alone.
- [ ] Retain the evidence used to match an executing message to its initiating message.

## 4. Message Validation Invariants

The OP Stack derivation specification defines important validity requirements.

An executing message:

- MUST have a corresponding initiating message.
- MUST reference an initiating message from a chain in the applicable dependency set.
- MUST satisfy the timestamp constraints.
- MUST be rejected if it is invalid under the applicable protocol rules.

The timestamp constraints include:

- Initiating timestamp must not be later than the execution block timestamp.
- Initiating timestamp must not be earlier than the execution timestamp minus the expiry window.

The applicable activation rules must also be respected.

### SIO Requirements

- [ ] Validate source-message existence.
- [ ] Validate source chain membership in the applicable dependency set.
- [ ] Validate timestamp constraints.
- [ ] Validate the relevant source log and message payload.
- [ ] Preserve the applicable activation configuration.
- [ ] Return UNKNOWN or INCONCLUSIVE when required evidence is unavailable.
- [ ] Distinguish an observed mismatch from a proven protocol-invalid message.

SIO must not infer validity from incomplete RPC responses.

## 5. Dependency Set

The dependency set defines which chains may originate messages accepted by destination chains.

Important properties:

- It is configured per cluster.
- Chains in the dependency set can accept messages from other chains in that set.
- The local chain is included in its own dependency set.
- Chain IDs in the dependency set must fit within uint64.
- Software should be designed to support chain IDs up to uint256.
- Dependency-set changes are network upgrades.
- Chains cannot simply be removed from the dependency set under the documented rules.

### SIO Requirements

- [ ] Represent dependency-set membership explicitly.
- [ ] Associate dependency-set data with a cluster and configuration version.
- [ ] Preserve the source of the configuration.
- [ ] Never assume all OP Stack chains belong to one dependency set.
- [ ] Never infer membership from chain name or RPC availability.
- [ ] Treat missing or outdated configuration as incomplete evidence.

## 6. Safety Levels

OP Stack safety is a spectrum. The terminology must be preserved accurately.

The Supervisor specification describes these levels:

- `unsafe`
- `cross-unsafe`
- `local-safe`
- `safe`
- `finalized`

The verifier specification describes safety levels and their protocol meaning.

### Unsafe

Represents the lowest-latency state.

Remote unsafe inputs are trusted based on their inclusion in a sequencer-produced block.

### Cross-Unsafe

Represents unsafe blocks whose cross-chain dependencies have been verified.

The dependency graph must be resolved, and all cross-chain messages must be valid.

At least one dependency may still be unsafe.

### Local-Safe

Represents a block that has been locally derived and is not yet necessarily cross-verified.

It must not be confused with cross-safe.

### Safe

Represents a state in which the relevant cross-chain dependency graph has been resolved and the required data has been published to the data availability layer.

Safe blocks may still be reorganized. A relevant reorganization must invalidate affected safe blocks.

### Finalized

Represents the highest documented safety level.

Finalized inputs must not be reorganized under the Ethereum economic-security assumptions described by the specification.

### Important Terminology Rule

SIO must not use a simplified set of labels that silently merges different protocol states.

In particular:

- `local-safe` and `safe` are distinct.
- `cross-unsafe` is not equivalent to `safe`.
- `finalized` must not be inferred from RPC provider agreement.
- An analytical classification must be distinguishable from an observed Supervisor safety level.

### Current specification review — 2026-12-26

Reviewed against the current official OP Stack pages:
- Verifier: https://specs.optimism.io/interop/verifier.html
- Supervisor: https://specs.optimism.io/interop/supervisor.html
- Messaging: https://specs.optimism.io/interop/messaging.html

Important implementation consequences:
- The Verifier safety labels are `unsafe`, `cross-unsafe`, `safe`, and `finalized`; `local-safe` is exposed as a distinct Supervisor safety level. Do not force these into one total ordering.
- `cross-unsafe` requires the full dependency graph to be resolved for valid cross-chain messages, while at least one dependency may remain unsafe.
- `safe` requires the relevant cross-unsafe dependency graph to be resolved and data to be available.
- The Messaging specification resolves graph components and explicitly supports cyclic and transitive dependencies. A cycle is not automatically invalid.
- For a given safety view, dependencies pointing outside that view invalidate the component for that view. Such a dependency may become valid if the safety view changes.
- SIO does not currently implement full canonical-block filtering, message validity, data-availability verification, or Supervisor-equivalent component resolution. Its output must therefore remain an explicitly conservative analytical result, not a protocol verdict.

### SIO Requirements

- [ ] Preserve the exact observed safety label.
- [ ] Preserve the source of the safety information.
- [ ] Distinguish local safety from cross-chain safety.
- [ ] Distinguish protocol-reported status from SIO-derived status.
- [ ] Represent missing safety information explicitly.
- [ ] Never promote a block to a higher safety level based solely on SIO analysis.

## 7. Dependency Graph Semantics

The messaging specification models interoperability through a graph of blocks and dependencies.

The graph includes:

- Block vertices.
- Parent-block relationships.
- Cross-chain message relationships.
- Transitive dependencies.
- Cyclic dependencies.

The specification resolves dependency relationships using graph components so that cycles and transitive dependencies can be handled.

A safety view is defined as a subset of canonical blocks across chains with the specified safety label or a higher label.

Dependencies on blocks outside that safety view are invalid for that view. They may become valid when the safety view changes.

### SIO Requirements

- [ ] Model blocks as graph vertices.
- [ ] Model parent relationships explicitly.
- [ ] Model initiating and executing message dependencies.
- [ ] Preserve the direction and evidence of each dependency.
- [ ] Support strongly connected component analysis.
- [ ] Handle cycles without uncontrolled recursion.
- [ ] Evaluate safety views using the applicable protocol semantics.
- [ ] Do not treat an arbitrary graph traversal as a complete protocol verifier.

## 8. Message Expiry

Message expiry involves two distinct concepts.

### EXPIRY_WINDOW

The protocol-level time window used when validating whether an executing message is within the allowed time range.

The derivation and messaging specifications define the applicable expiry-window constraints.

### EXPIRY_PERIOD

The messenger configuration used by the message-expiry mechanism.

The predeploy specification documents a production value of 691200 seconds, or eight days.

The message-expiry specification requires the configured expiry period to be at least as large as the protocol expiry window.

These values serve different purposes and must not be treated as interchangeable.

### SIO Requirements

- [ ] Represent protocol expiry-window rules separately from messenger expiry-period configuration.
- [ ] Record the applicable chain configuration.
- [ ] Validate timestamps using the protocol rule.
- [ ] Do not assume every chain has identical configuration without evidence.
- [ ] Do not classify a message as expired solely because an observation is old.
- [ ] Distinguish protocol message validity from application-level expiry state.
- [ ] Preserve uncertainty when the relevant configuration or timestamp is unavailable.

## 9. Supervisor and Observability Boundaries

The Supervisor indexes data from chains in a cluster and determines safety levels for executing messages.

It exposes information including:

- local-unsafe references
- local-safe references
- cross-unsafe references
- cross-safe references
- finalized references
- synchronization status
- safety checks for message access lists

The Supervisor is an implementation detail of native interoperability, not the only possible architecture.

### SIO Requirements

- [ ] Treat Supervisor information as an explicitly identified evidence source.
- [ ] Record the time and configuration associated with each observation.
- [ ] Do not claim to reproduce Supervisor behavior unless the relevant behavior is implemented and tested.
- [ ] Do not claim equivalence with Supervisor safety decisions.
- [ ] Keep independent analysis clearly separated from protocol-provided status.

## 10. Canonicality and RPC Evidence

RPC responses are observations from configured endpoints.

Agreement between two or more RPC providers does not independently prove:

- canonicality
- protocol validity
- cross-chain safety
- finality

A disagreement may indicate inconsistent observations, different synchronization states, endpoint failure, or other causes requiring further investigation.

### SIO Requirements

- [ ] Record endpoint identity.
- [ ] Record observation timestamps.
- [ ] Preserve block hashes and parent hashes.
- [ ] Preserve conflicting responses.
- [ ] Distinguish endpoint agreement from protocol verification.
- [ ] Use UNKNOWN or INCONCLUSIVE when canonicality cannot be established from available evidence.

## 11. Analytical Result Categories

SIO should distinguish the following categories.

### OBSERVED

A value or event directly returned by an identified evidence source.

### DERIVED

A result calculated from recorded observations using a documented algorithm.

### INCOMPLETE

Required information is missing or unavailable.

### CONFLICTING

Two or more observations disagree in a relevant way.

### UNKNOWN

Available evidence is insufficient to support a conclusion.

### INVALID

A specific validation rule has failed with sufficient evidence to identify the failure.

These categories describe SIO's evidence and analysis. They do not replace protocol safety labels.

## 12. Specification Review Checklist

Before implementing protocol-sensitive behavior:

- [ ] Confirm the relevant official specification.
- [ ] Record the review date.
- [ ] Record the applicable network configuration.
- [ ] Identify the exact protocol invariant.
- [ ] Identify the required evidence fields.
- [ ] Define behavior when evidence is missing.
- [ ] Define behavior when observations conflict.
- [ ] Add positive and negative test cases.
- [ ] Document any difference between SIO analysis and protocol behavior.

## 13. Implementation Gate

The dependency graph core may be implemented using the documented graph model.

However, protocol-sensitive safety conclusions must remain deferred until their semantics have been reviewed against the applicable specifications.

The initial implementation must prioritize:

1. Correct domain types.
2. Deterministic graph operations.
3. Explicit evidence references.
4. Conservative handling of incomplete data.
5. Tests for graph structure and traversal.

No protocol-validity or finality claim may be introduced merely because a graph algorithm passes synthetic tests.

---

End of Specification Alignment.
## M4 — Conservative Safety Analysis

The safety-analysis module records protocol safety labels as observations
and keeps derived analytical conclusions separate from those observations.

- `local-safe` is not treated as cross-chain `safe`.
- Missing observations produce UNKNOWN.
- Conflicting observations produce INCONCLUSIVE.
- Non-canonical blocks produce INVALID.
- Incomplete or unconfirmed evidence cannot support a safety view.
- Dependency uncertainty propagates conservatively.
- Dependency cycles are reported as graph incidents; a cycle alone does not make otherwise supported members unsafe or unknown.
- RPC-provider agreement is not proof of canonicality or finality.

This module is an independent analytical component, not an implementation
of the OP Stack Supervisor or Verifier.
