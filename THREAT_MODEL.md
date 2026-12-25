# Superchain Interop Observatory

# Threat Model

Document: THREAT_MODEL.md
Project: Superchain Interop Observatory (SIO)
Version: 0.1.0
Status: Initial Security Specification

---

## 1. Purpose

This document defines the security boundaries, threat assumptions, failure scenarios, and defensive principles of the Superchain Interop Observatory.

SIO is an independent, read-only observability system for native OP Stack interoperability.

Its security objective is to produce traceable and reproducible analysis without presenting incomplete or unreliable observations as authoritative protocol truth.

## 2. Security Objectives

SIO must preserve the following properties:

### 2.1 Evidence Integrity

Collected observations must retain their original source, identifiers, timestamps, and validation context.

### 2.2 Analytical Correctness

Derived results must follow documented rules and must be reproducible from the same input evidence.

### 2.3 Uncertainty Preservation

Missing, conflicting, stale, or incomplete observations must not be silently interpreted as safe.

### 2.4 Read-Only Operation

SIO must not sign transactions, submit transactions, or modify blockchain state.

### 2.5 Operational Transparency

Every analytical conclusion must expose its evidence, assumptions, and limitations.

## 3. System Assets

The following assets require protection:

- RPC endpoint configuration.
- Chain identifiers and network configuration.
- Block observations.
- Message evidence.
- Dependency graph data.
- Safety analysis results.
- Incident replay records.
- Evidence provenance.
- Stored analysis history.

Private keys and signing credentials are explicitly outside the system's requirements.

## 4. Trust Boundaries

SIO interacts with external infrastructure that it does not control.

### External RPC Providers

RPC providers supply observations but are not automatically trusted as authoritative sources.

### OP Stack Networks

Network specifications and observed chain data provide the basis for analysis.

### Local Analysis Engine

The graph engine and safety analysis engine transform observations into derived results.

### Persistent Storage

Stored observations and reports must preserve provenance and integrity.

No external observation should bypass validation and enter the analytical engine as unquestioned truth.

## 5. Threat Scenarios

### T1: Incorrect RPC Responses

Threat: An RPC provider returns incorrect, inconsistent, incomplete, or manipulated data.

Potential impact:

- Incorrect block identification.
- Invalid message relationships.
- Misleading dependency graphs.
- Incorrect analytical conclusions.

Defensive measures:

- Validate chain IDs.
- Compare independent observations where configured.
- Preserve endpoint identity.
- Detect conflicting block hashes.
- Report unresolved disagreement.

### T2: RPC Endpoint Failure

Threat: An endpoint becomes unavailable, returns timeouts, or provides incomplete responses.

Potential impact:

- Missing observations.
- Incomplete dependency graphs.
- Delayed incident detection.

Defensive measures:

- Explicit endpoint health tracking.
- Request failure recording.
- Missing-data indicators.
- No silent substitution of missing evidence.

### T3: Chain Reorganization

Threat: Previously observed blocks are replaced by another canonical chain history.

Potential impact:

- Invalidated block observations.
- Changed message dependencies.
- Downstream graph changes.
- Incorrect historical conclusions if old evidence is treated as current.

Defensive measures:

- Preserve block hashes and parent hashes.
- Detect conflicting observations for the same block height.
- Recalculate affected dependency relationships.
- Preserve historical observations.
- Distinguish observed history from current analytical state.

### T4: Incomplete Dependency Graph

Threat: A required source block, destination block, or message dependency is missing.

Potential impact:

- Incorrect safety evaluation.
- Incomplete reorganization impact calculation.
- Hidden downstream dependencies.

Defensive measures:

- Explicit missing-dependency states.
- Conservative graph evaluation.
- Incomplete-impact reporting.
- Evidence completeness indicators.

### T5: Incorrect Message Association

Threat: A message is associated with the wrong source or destination evidence.

Potential impact:

- False dependency edges.
- Incorrect graph topology.
- Misleading incident reports.

Defensive measures:

- Validate message identifiers.
- Match exact source block and log references.
- Validate relevant chain identifiers.
- Preserve message evidence provenance.
- Reject ambiguous associations.

### T6: Stale or Conflicting Safety Information

Threat: Safety observations originate from different times, sources, or incompatible network views.

Potential impact:

- Incorrect safety classification.
- Misleading operator decisions.

Defensive measures:

- Record observation timestamps.
- Preserve the original source of safety information.
- Detect conflicting observations.
- Avoid unsupported safety upgrades.
- Return UNKNOWN when evidence is insufficient.

### T7: Dependency Cycles

Threat: Cross-chain dependencies form cycles in the graph.

Potential impact:

- Recursive evaluation problems.
- Infinite processing loops.
- Incorrect dependency resolution.

Defensive measures:

- Strongly connected component detection.
- Deterministic cycle handling.
- Explicit graph evaluation rules.
- Synthetic cycle test cases.

### T8: Malformed External Data

Threat: RPC responses or external data contain malformed fields, unexpected types, or invalid values.

Potential impact:

- Parser failures.
- Incorrect graph construction.
- Resource exhaustion.

Defensive measures:

- Input schema validation.
- Type-safe domain models.
- Bounded request and processing limits.
- Explicit parsing failures.
- Automated malformed-input tests.

### T9: Evidence Tampering

Threat: Stored observations or generated reports are modified without detection.

Potential impact:

- Loss of reproducibility.
- Misleading incident investigations.
- Incorrect historical analysis.

Defensive measures:

- Preserve original observation references.
- Record analysis versions.
- Avoid silent evidence overwrites.
- Use integrity checks where appropriate.
- Maintain reproducible input datasets.

### T10: Shared Infrastructure Between RPC Providers

Threat: Two apparently independent endpoints rely on the same underlying infrastructure or data source.

Potential impact:

- False confidence from endpoint agreement.
- Undetected common-mode failures.

Defensive measures:

- Document provider identity where known.
- Avoid treating endpoint agreement as cryptographic proof.
- Preserve provider-specific observations.
- Report independence limitations.

## 6. Failure Classification

SIO must distinguish the following conditions:

| Condition | Required behavior |
|---|---|
| Valid and sufficient evidence | Continue analysis |
| Missing evidence | UNKNOWN |
| Conflicting observations | INCONCLUSIVE |
| Endpoint unavailable | Record failure |
| Invalid message association | Reject association |
| Incomplete graph | Report incomplete result |
| Detected reorganization | Recalculate affected analysis |
| Unrecognized input | Reject or quarantine |

These classifications describe SIO's analytical behavior. They do not replace protocol-defined validity or safety rules.

## 7. Core Security Invariants

The following invariants must be maintained:

1. SIO never signs or submits blockchain transactions.
2. RPC agreement alone never establishes protocol finality.
3. Missing evidence never silently becomes positive safety evidence.
4. Conflicting observations remain distinguishable.
5. Every derived conclusion must be traceable to its inputs.
6. Reorganization analysis must account for known downstream dependencies.
7. Identical recorded inputs and analysis versions must produce deterministic outputs.
8. External data must be validated before entering the domain model.
9. Unknown states must remain visible to operators.
10. SIO must never claim to replace OP Stack protocol components.

## 8. Out-of-Scope Threats

The initial project does not attempt to defend against:

- Compromise of OP Stack consensus itself.
- Compromise of every RPC provider simultaneously.
- Attacks against external blockchain infrastructure.
- Protocol-level economic attacks.
- Private-key compromise, because SIO does not require private keys.
- Security guarantees that depend on unimplemented cryptographic verification.

These limitations must remain explicit in project documentation.

## 9. Security Testing Strategy

Security validation must include:

- Incorrect RPC response fixtures.
- Conflicting block hash observations.
- Missing message evidence.
- Reorganization scenarios.
- Malformed RPC data.
- Dependency cycles.
- Stale observation scenarios.
- Endpoint disagreement.
- Deterministic replay checks.
- Evidence integrity checks.

Every identified failure mode should have a corresponding test where practical.

## 10. Security Acceptance Criteria

The initial security model is considered established when:

- Trust boundaries are documented.
- External observations are validated.
- Uncertainty is represented explicitly.
- Conflicting evidence is preserved.
- Reorganization scenarios are testable.
- Dependency cycles are handled deterministically.
- Analytical conclusions retain evidence provenance.
- Read-only operation is enforced.

## 11. Security Philosophy

SIO must prefer an honest UNKNOWN result over an unsupported SAFE conclusion.

Its purpose is not to create confidence where evidence is missing.

Its purpose is to make the available evidence, its limitations, and its implications understandable and reproducible.

End of Threat Model.
## M4 Safety Analysis Controls

The M4 safety-analysis module preserves uncertainty rather than promoting
incomplete evidence to a positive safety conclusion.

It records missing observations, conflicting labels, non-canonical blocks,
uncertain dependencies and unresolved dependency cycles as explicit
analytical outcomes or incidents.

The module does not independently establish protocol finality, canonicality,
data availability or Supervisor equivalence.
