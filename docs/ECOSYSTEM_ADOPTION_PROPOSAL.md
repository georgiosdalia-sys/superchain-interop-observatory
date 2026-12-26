# Superchain Interop Observatory — Ecosystem Adoption Proposal

## Executive summary

The Superchain Interop Observatory (SIO) proposes a neutral, read-only
evidence and resilience-observation layer for OP Stack Superchain ecosystems.
It publishes structured observations, dependency exposure reports,
conditional recovery projections, deterministic simulations, and versioned
Resilience Passports through an open evidence interchange format.

SIO complements existing protocol clients, explorers, monitoring systems,
and incident processes. It does not replace the OP Stack Supervisor,
Verifier, sequencers, bridge contracts, or canonical protocol rules.

## Problem and opportunity

Cross-chain applications depend on multiple chains, RPC providers, and
message/dependency relationships. During provider disagreement, partial
availability, or a hypothetical reorganization, operators need to distinguish:
- What was directly observed.
- Which source supplied each observation.
- Which dependencies are confirmed, incomplete, conflicting, or unknown.
- Which downstream blocks or messages may be exposed under a stated scenario.
- What evidence must be recollected before an operational decision.

SIO makes those distinctions explicit and machine-readable.

## Proposed adoption surfaces

1. **Evidence Bundle v1.0.0** — portable JSON interchange for block,
   endpoint-observation, and dependency evidence.
2. **Read-only Developer API** — list and retrieve versioned Resilience
   Passports, public Outcome Reports, and their supporting evidence references.
3. **Resilience Passport** — a compact, provenance-preserving report for a
   chain/scenario assessment, including uncertainty and limitations.
4. **External adapter SDK** — a narrow read-only interface for RPC providers,
   explorers, monitoring systems, and internal platform teams.
5. **Simulation and outcome intelligence** — deterministic scenario testing
   and evidence-bounded operational trend summaries.

## Suggested adoption path

### Phase 1 — Independent evaluation
- Review the Evidence Bundle JSON Schema and OpenAPI contract.
- Run the reference consumer against published v1 fixtures.
- Validate a small read-only RPC observation range in a non-production setup.
- Compare provenance and uncertainty semantics with existing monitoring data.

### Phase 2 — Pilot integration
- Implement one external adapter in a partner-controlled environment.
- Exchange sanitized evidence bundles for a limited chain pair.
- Compare SIO output with the partner's incident and monitoring records.
- Document false-positive/negative examples and gaps; do not infer statistical
  rates without independently labelled ground truth.

### Phase 3 — Operational adoption
- Agree data publication, ownership, retention, and incident-response policy.
- Integrate passport links into operator dashboards or incident runbooks.
- Establish compatibility tests for future schema versions.
- Publish a governance process for changes to the open standard.

## Governance principles

- Read-only by default; no transaction signing or protocol control.
- Preserve endpoint identity and evidence provenance.
- Never convert missing/conflicting evidence into a positive safety assertion.
- No majority-vote canonical endpoint selection.
- No arbitrary numeric reliability score without calibration and ground truth.
- Version schemas explicitly and maintain compatibility fixtures.
- Keep limitations and assumptions visible in every public report.

## Success measures for a pilot

- Independent consumer can parse the published v1 bundle without SIO code.
- Adapter can collect bounded RPC observations and preserve disagreement.
- Operators can trace every finding to source evidence.
- Pilot participants can reproduce a scenario result from its archived inputs.
- Schema compatibility changes are detected by automated conformance tests.

These are proposed pilot measures, not achieved adoption metrics.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Provider agreement mistaken for truth | Explicitly label observations; do not infer canonicality or finality. |
| Incomplete evidence mistaken for safety | Conservative UNKNOWN/INCOMPLETE states and visible limitations. |
| Public disclosure of secrets or incidents | Sanitization, dataset review, and operator publication approval. |
| Schema fragmentation | Versioned JSON Schema, OpenAPI, and independent consumer fixtures. |
| Forecast overinterpretation | Linear operational metric trends only; no event probabilities or confidence claims. |
| Operational dependence on one provider | Preserve per-endpoint observations and disagreements. |

## Requested next step

Invite a small number of OP Stack ecosystem operators, infrastructure
providers, and application teams to review the v1 standard and participate in
a bounded, non-production compatibility pilot. No endorsement or partnership
is implied by this proposal.
