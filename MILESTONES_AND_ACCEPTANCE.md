# Superchain Interop Observatory

## Milestones and Acceptance Criteria

**Document:** MILESTONES_AND_ACCEPTANCE.md  
**Project:** Superchain Interop Observatory (SIO)  
**Version:** 0.1.0  
**Status:** Initial Development Roadmap

---

## 1. Purpose

This document defines the implementation milestones, deliverables, verification requirements, and acceptance criteria for the Superchain Interop Observatory (SIO).

Its purpose is to make development measurable and prevent planned capabilities from being presented as implemented or production-ready before they have been verified.

SIO remains an independent, read-only observability and safety-analysis system for native OP Stack interoperability.

It does not replace protocol components or independently establish protocol validity, canonicality, or finality.

## 2. Milestone Governance

Every milestone must have:

- Explicit scope.
- Defined deliverables.
- Testable acceptance criteria.
- Documented limitations.
- Reproducible verification evidence.

A milestone is not complete merely because its code has been written.

Completion requires successful verification of its acceptance criteria.

If a requirement cannot be verified, its status must remain incomplete or explicitly blocked.

### Status Definitions

- **PLANNED:** Work has not started.
- **IN_PROGRESS:** Implementation or verification is underway.
- **BLOCKED:** Work cannot proceed because of an unresolved dependency.
- **VERIFIED:** All defined acceptance criteria have passed.
- **DEFERRED:** Work has intentionally been postponed, with a documented reason.

No milestone may be marked VERIFIED based solely on documentation or unexecuted tests.

## 3. M0: Architecture Foundation

### Objective

Establish the system architecture, domain model, security boundaries, and specification-alignment process.

### Deliverables

- README.md
- ARCHITECTURE.md
- THREAT_MODEL.md
- RESEARCH_AND_DIFFERENTIATION.md
- MILESTONES_AND_ACCEPTANCE.md
- Initial domain model.
- Documented system boundaries.
- Initial testing strategy.

### Acceptance Criteria

- [ ] All core domain entities are documented.
- [ ] The five architectural layers are defined.
- [ ] Trust boundaries and threat scenarios are documented.
- [ ] Read-only operational boundaries are explicit.
- [ ] Unknown and conflicting evidence are treated conservatively.
- [ ] Relevant OP Stack specifications are referenced.
- [ ] Planned capabilities are clearly distinguished from implemented capabilities.
- [ ] Documentation is internally consistent.

### Exit Condition

The architecture and development boundaries are sufficiently defined to begin implementation of the graph core.

## 4. M1: Dependency Graph Core

### Objective

Implement a deterministic graph engine capable of representing block relationships and cross-chain dependencies.

### Deliverables

- Typed graph domain structures.
- Block vertex representation.
- Parent-child dependency edges.
- Cross-chain dependency edges.
- Graph construction and validation.
- Dependency traversal.
- Descendant identification.
- Strongly connected component detection.
- Synthetic test fixtures.

### Acceptance Criteria

- [ ] Graph vertices have stable, explicit identifiers.
- [ ] Duplicate vertices are handled deterministically.
- [ ] Duplicate edges are handled deterministically.
- [ ] Parent-child relationships are represented correctly.
- [ ] Cross-chain dependencies preserve their evidence references.
- [ ] Missing vertices are detected and reported.
- [ ] Dependency traversal returns deterministic results.
- [ ] Strongly connected components are detected correctly.
- [ ] Cycles do not cause uncontrolled recursion.
- [ ] Identical input graphs produce identical outputs.
- [ ] Unit tests cover normal, boundary, and malformed graph cases.

### Required Test Scenarios

- Linear dependency chain.
- Multiple dependent chains.
- Branching dependency graph.
- Missing dependency vertex.
- Duplicate dependency edge.
- Cyclic dependency graph.
- Disconnected graph components.
- Large synthetic graph.

### Exit Condition

The graph engine passes its automated test suite and produces deterministic dependency-analysis results.

## 5. M2: Evidence Collection and Validation

### Objective

Collect and validate observable block and message evidence from configured OP Stack RPC endpoints.

### Deliverables

- RPC endpoint configuration.
- Chain identification.
- Block header observation.
- Relevant log observation.
- Message identifier representation.
- Source log matching.
- Payload consistency checks.
- Observation provenance.
- Endpoint availability and disagreement reporting.

### Acceptance Criteria

- [ ] RPC endpoints are explicitly configured.
- [ ] Chain identity is checked before accepting observations.
- [ ] Block number and block hash are preserved.
- [ ] Parent hash and timestamp are preserved.
- [ ] Log index and transaction hash are preserved where available.
- [ ] Message identifiers are represented according to the applicable OP Stack specification.
- [ ] Source message evidence is matched against the relevant source log.
- [ ] Payload comparison follows the applicable serialization rules.
- [ ] Missing evidence produces UNKNOWN or INCONCLUSIVE.
- [ ] Conflicting endpoint observations remain distinguishable.
- [ ] RPC errors and timeouts are explicitly recorded.
- [ ] No RPC observation is automatically treated as protocol truth.
- [ ] Automated tests cover malformed, missing, and conflicting evidence.

### Specification Requirement

Message validation must follow the applicable OP Stack interoperability specifications and the relevant network configuration.

Protocol constants, expiry behavior, identifier fields, and message semantics must not be assumed without specification verification.

### Exit Condition

The evidence collection layer produces traceable observations and conservative validation results under tested conditions.

## 6. M3: Reorganization Impact Analysis

### Objective

Identify graph dependencies that may be affected by a hypothetical source-block reorganization.

### Deliverables

- Affected block identification.
- Downstream dependency traversal.
- Affected-chain calculation.
- Impact classification.
- Incomplete graph detection.
- Deterministic impact reports.

### Acceptance Criteria

- [ ] A source block can be identified unambiguously.
- [ ] All reachable dependent vertices are identified.
- [ ] Affected chains are calculated correctly.
- [ ] Dependency cycles are handled safely.
- [ ] Missing graph information is reported.
- [ ] Incomplete impact analysis is never presented as complete.
- [ ] Every impact result references its underlying graph evidence.
- [ ] Identical graph inputs produce identical impact reports.
- [ ] Tests cover branching, cyclic, disconnected, and incomplete graphs.

### Important Limitation

An impact report describes potential analytical consequences of a hypothetical reorganization.

It does not predict that a reorganization will occur or independently establish protocol consequences.

### Exit Condition

Reorganization impact calculations pass deterministic tests and clearly expose uncertainty and incomplete evidence.

## 7. M4: Safety Analysis and Incident Intelligence

### Objective

Evaluate observable dependency relationships against explicitly defined safety views and produce explainable incident reports.

### Deliverables

- Safety-view model.
- Specification-aligned safety interpretation.
- Conservative safety resolution.
- Dependency safety evaluation.
- Incident classification.
- Evidence-backed reports.
- Unknown and inconclusive state handling.

### Acceptance Criteria

- [ ] Safety terminology is aligned with the applicable OP Stack specifications.
- [ ] Observed safety information is separated from derived analytical conclusions.
- [ ] Safety evaluation accounts for relevant dependencies.
- [ ] Missing safety information produces an explicit unknown result.
- [ ] Conflicting evidence is not silently discarded.
- [ ] Endpoint agreement is not treated as proof of canonicality.
- [ ] Protocol finality is not independently claimed.
- [ ] Incident classifications include supporting evidence.
- [ ] Every report records relevant assumptions and limitations.
- [ ] Tests cover safe, unsafe, conflicting, and incomplete scenarios.

### Exit Condition

Safety analysis produces explainable, evidence-backed results without exceeding the system's defined protocol boundaries.

## 8. Cross-Cutting Validation and Benchmarking Foundation — VERIFIED

### Objective

Evaluate correctness, scalability, performance, and reproducibility in controlled environments.

### Deliverables

- Controlled test-environment configuration.
- Integration test suite.
- Deterministic replay suite.
- Benchmark datasets.
- Performance measurements.
- Documented test methodology.
- Known limitations and failure analysis.

### Acceptance Criteria

- [ ] Integration tests run against a controlled environment.
- [ ] Test inputs and environment configuration are documented.
- [ ] Deterministic replay produces identical results for identical recorded inputs.
- [ ] Graph construction throughput is measured.
- [ ] Dependency traversal latency is measured.
- [ ] Reorganization impact analysis performance is measured.
- [ ] Memory consumption is measured.
- [ ] Endpoint disagreement scenarios are tested.
- [ ] Evidence completeness is evaluated.
- [ ] False-positive and false-negative behavior is assessed against defined test cases.
- [ ] Benchmark results are reproducible.
- [ ] Performance claims include methodology and test conditions.
- [ ] Known limitations are published.

### Exit Condition

The project has reproducible validation results and documented evidence supporting its published correctness and performance claims.

## 9. Cross-Milestone Quality Gates

The following requirements apply to every milestone.

### Evidence Integrity

- Every observation must retain provenance.
- Derived results must reference their inputs.
- Conflicting observations must remain distinguishable.
- Missing evidence must never be silently replaced by assumptions.

### Determinism

- Identical recorded inputs must produce identical analytical outputs.
- Ordering and serialization must be deterministic where required.
- Replay results must be reproducible.

### Security

- No private keys are required.
- No transaction signing is permitted.
- No transaction submission is permitted.
- RPC access remains read-only.
- External input must be validated.

### Specification Alignment

- Protocol-sensitive behavior must be checked against the relevant OP Stack specifications.
- Specification versions and assumptions must be documented.
- Changes in specifications must trigger an appropriate review.

### Testing

- Tests must be executable and repeatable.
- Failed tests must not be presented as successful.
- Test coverage must include negative and incomplete-evidence cases.
- Unverified functionality must remain explicitly marked.

## 10. Performance Measurement Framework

The project will measure performance using reproducible workloads.

Initial metrics include:

| Metric | Measurement |
|---|---|
| Graph construction throughput | Vertices and edges processed per second |
| Dependency traversal latency | Time required to calculate reachable dependencies |
| Reorganization analysis latency | Time required to calculate an impact set |
| Memory consumption | Peak memory under defined workloads |
| Evidence ingestion throughput | Observations processed per second |
| Detection latency | Time between available evidence and reported detection |
| Replay consistency | Identical output across repeated runs |
| Endpoint disagreement | Frequency and classification of conflicting observations |

No target value is considered achieved until supported by actual measurements.

Benchmark results must include hardware, software versions, dataset size, workload characteristics, and test methodology.

## 11. Release Readiness

A release candidate must satisfy all applicable requirements:

- [ ] All included features have automated tests.
- [ ] Tests have been executed successfully.
- [ ] Security boundaries have been reviewed.
- [ ] Specification-sensitive behavior has been reviewed.
- [ ] Known limitations are documented.
- [ ] No unsupported protocol-validity or finality claims are made.
- [ ] Installation and execution instructions are reproducible.
- [ ] Release notes accurately describe implemented functionality.

A release must not imply production readiness unless that status is supported by a separate and documented validation process.

## 12. Change Management

Changes to architecture, domain semantics, safety interpretation, or protocol assumptions must include:

- Description of the change.
- Reason for the change.
- Affected milestones.
- Relevant specification references.
- Test impact.
- Compatibility considerations.
- Updated documentation where necessary.

Acceptance criteria may evolve, but changes must remain explicit and reviewable.

## 13. Current Project Status

All milestones begin as PLANNED or IN_PROGRESS until their acceptance criteria have been verified.

Documentation completion does not imply implementation completion.

The initial development priority is:

1. Complete architecture and threat-model review.
2. Validate protocol-sensitive assumptions.
3. Implement the dependency graph core.
4. Establish deterministic synthetic tests.
5. Proceed to evidence collection only after the graph foundation is verified.

---

End of Milestones and Acceptance Criteria.
## M4 — VERIFIED

M4 safety analysis and incident intelligence has passed its defined acceptance
criteria on the implementation branch `fix/m4-safety-analysis-hardening`.

Verification evidence:
- GitHub Actions run: https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51950599846
- Verified commit: `dc332dcfb8ad83500a6716dd7534a0bd44005866`
- Dependency installation: passed.
- TypeScript typecheck: passed.
- Production build: passed.
- Complete Vitest suite: passed.

Acceptance review:
- [x] Safety terminology and the distinction between Verifier and Supervisor
      views are documented against the official OP Stack specifications.
- [x] Observed labels are retained separately from derived analytical states.
- [x] Dependency evidence is evaluated conservatively and propagated
      deterministically, including escalation when stronger invalid evidence
      is discovered.
- [x] Missing observations and incomplete dependencies produce UNKNOWN.
- [x] Conflicting observations produce INCONCLUSIVE.
- [x] RPC agreement is not treated as proof of canonicality.
- [x] Protocol finality is not independently claimed.
- [x] Incidents retain block references and supporting evidence.
- [x] Reports include assumptions and implementation limitations.
- [x] Automated tests cover supported, unsafe, conflicting, incomplete,
      non-canonical, multi-hop dependency, cycle, and invalid-dependency cases.

Scope boundary:
M4 is verified as SIO's conservative analytical safety component. It is not
an implementation of the OP Stack Supervisor or Verifier and does not claim
independent protocol validity, data-availability verification, canonicality,
or finality.

M4 status: VERIFIED. M5 may begin after this change is integrated into main.


## Engineering Validation Foundation — VERIFIED

The controlled validation and benchmarking foundation is complete at the explicitly documented scope. This is a cross-cutting quality gate, not the strategic M5 product milestone.

### Verified implementation
- Deterministic replay compares BigInt-safe serialized reports for reordered
  graph/evidence inputs.
- Controlled RPC integration starts two local loopback HTTP JSON-RPC servers
  on ephemeral ports and verifies endpoint-labelled conflicting block
  observations through the real HTTP client request path.
- Existing RPC fixtures cover endpoint disagreement without selecting a
  canonical endpoint.
- Dependency graph now maintains deterministic outgoing/incoming indexes and
  exposes breadth-first `getReachableBlocks` traversal. Tests cover ordering,
  cycles, evidence variants, and clearing indexes.
- Reorganization fixtures cover complete, missing, unknown, incomplete, and
  conflicting evidence and deterministic impact results.
- Synthetic benchmarks measure graph construction throughput, dependency
  traversal, strongly connected components, and reorganization impact.

### Final CI verification
- Branch commit: `d891c1f9b959a4b492730eec5d69f8c3c1ff2c0d`.
- GitHub Actions run:
  https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51952557622
- Result: SUCCESS — dependency install, typecheck, build, 50 tests across
  5 test files, and synthetic benchmark smoke runs at 1,000 / 5,000 /
  10,000 blocks all passed.
- Runtime: Node.js v20.20.2, GitHub-hosted Linux x64 runner.
- Controlled local integration requires no external RPC service, API key,
  wallet, signing, or transaction submission.

### Repeated synthetic benchmark results

One warm-up and three measured runs per size; values below are medians.
Process high-water RSS for the complete benchmark process was 201,019,392
bytes. Full sample timings and methodology are in `benchmarks/README.md`.

| Blocks | Dependencies | Build median (ms) | Build throughput (vertices + edges/s) | Traversal median (ms) | SCC median (ms) | Reorg median (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 999 | 10.896 | 183,462 | 3.983 | 4.068 | 10.897 |
| 5,000 | 4,999 | 39.504 | 253,114 | 11.914 | 19.097 | 43.650 |
| 10,000 | 9,999 | 82.552 | 242,259 | 26.032 | 41.293 | 89.918 |

### Acceptance evidence matrix

- [x] Integration tests run against a controlled environment:
      local loopback HTTP JSON-RPC servers.
- [x] Test inputs and environment configuration documented.
- [x] Deterministic replay produces identical results for identical recorded
      inputs, including reordered insertion.
- [x] Graph construction throughput measured as vertices plus edges per second.
- [x] Dependency traversal latency measured independently.
- [x] Reorganization impact analysis performance measured.
- [x] Memory consumption measured using process high-water RSS; per-phase heap
      deltas are separately labelled as observational only.
- [x] Endpoint disagreement scenarios tested with separate endpoint identities.
- [x] Evidence completeness evaluated across complete and uncertain fixtures.
- [x] False-positive/negative behavior assessed against defined positive,
      conflict, unknown, and incomplete-evidence test cases.
- [x] Benchmark results use deterministic synthetic inputs, one warm-up, and
      three measured runs with medians and individual samples.
- [x] Performance results include methodology, software/runtime, platform,
      architecture, graph sizes, edge counts, timing, throughput, and RSS.
- [x] Known limitations are published.

### Scope and limitations

The controlled integration test exercises the actual HTTP JSON-RPC client
against local deterministic servers; it is not a live multi-node OP Stack
network test. Benchmarks are synthetic and in-process. Process peak RSS is a
whole-process high-water measurement, not an isolated per-phase peak. Heap
deltas are GC-sensitive. False-negative rates are not statistically measured
because the repository does not yet contain an independently labelled
ground-truth corpus. No production performance, protocol validity,
canonicality, finality, data-availability, or full Supervisor/Verifier
implementation claims are made.

**Engineering validation foundation status: VERIFIED.** This cross-cutting
quality foundation has passed its controlled acceptance criteria. It is not
the strategic M5 Dependency Risk Intelligence & Preflight product milestone.
Broader protocol-level validation and an independently labelled ground-truth
corpus remain future work.

## Multi-Chain Observation Foundation — VERIFIED (supports M2/M6)

### Objective
Establish a read-only observation coordinator for configured OP Stack chains
that compares independently configured RPC endpoint observations while
preserving endpoint provenance and uncertainty.

### Implemented
- Per-chain endpoint coordinator with explicit chain ID and configuration
  version; endpoint IDs are unique and endpoint results are sorted.
- Multi-chain coordinator observes configured chains independently and
  returns stable chain ordering.
- Only HTTP(S) endpoints are accepted; embedded URL credentials are rejected.
- Chain identity is checked before block retrieval. Numeric requested block
  heights are checked against the returned block number.
- Endpoint observations preserve endpoint ID, endpoint host/path identity,
  timestamp, returned block or explicit missing/error result.
- Aggregate outcomes are AGREEMENT, DISAGREEMENT, PARTIAL, and UNAVAILABLE.
  If partial availability and differing successful hashes coexist, status is
  PARTIAL and `hashDisagreement` remains true; no majority or canonical
  endpoint is selected.
- Tests cover agreement, disagreement, partial transport failure, chain-ID
  mismatch, missing blocks, total unavailability, invalid endpoint protocols,
  embedded credentials, malformed/duplicate chain IDs, wrong block heights,
  multi-chain ordering, and empty configuration.

### Acceptance Criteria
- [x] Chain ID and configuration version are explicit and validated.
- [x] Endpoint IDs are unique within a chain configuration.
- [x] Only HTTP(S) read-only RPC clients are used.
- [x] Endpoint chain identity is checked before accepting block data.
- [x] Observations retain endpoint ID, endpoint URL identity, timestamp,
      requested block, and returned block reference.
- [x] Endpoint failures and null block responses remain explicit; they are
      never silently converted into successful observations.
- [x] Aggregate outcomes distinguish AGREEMENT, DISAGREEMENT, PARTIAL, and
      UNAVAILABLE without selecting a canonical endpoint or using majority vote.
- [x] One endpoint failure does not erase successful observations from others.
- [x] Identical recorded endpoint responses produce deterministic aggregate
      classifications and stable ordering.
- [x] Tests cover chain-ID mismatch, agreement, disagreement, partial failure,
      missing blocks, and total unavailability.
- [x] No private keys, signing, transaction submission, or write RPC methods
      are introduced.
- [x] Operational assumptions and limitations are documented.

### Scope Boundary
The multi-chain observation foundation observes and compares RPC responses. Agreement is not proof of provider
independence, canonicality, validity, safety, or finality. This milestone does
not implement continuous polling, persistent storage, live Superchain network
monitoring, or the OP Stack Supervisor/Verifier.

### Final CI verification
- Final implementation commit: `3cbcacab95729d86fefbe4022f1f7220a766576b`.
- GitHub Actions run: https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51953430508
- Result: SUCCESS — install, typecheck, build, 64 tests across 7 files, and
  benchmark smoke test all passed.
- M6 tests cover independent multi-chain observation, endpoint disagreement,
  partial availability, invalid identity/configuration, block-height mismatch,
  and read-only URL boundaries.

### Scope and limitations
M6 performs on-demand read-only observations. It does not provide continuous
polling, persistent storage, live Superchain monitoring, provider independence
proof, canonicality, validity, safety, finality, or a full OP Stack
Supervisor/Verifier. RPC responses remain observations, not protocol truth.

**Observation foundation status: VERIFIED.** The defined endpoint-observation
criteria passed at the controlled scope above. This component supports evidence
ingestion and later prediction/recovery work; it does not complete strategic M6.



## Strategic Product Roadmap — aligned to the agreed direction

The product direction is **Superchain Resilience Infrastructure**, using
**Independent Superchain Assurance** as its evidence and trust foundation.
The validation/benchmarking and multi-chain observation work above are
cross-cutting engineering foundations and do not replace the product milestones.

### M5 — Dependency Risk Intelligence & Preflight (VERIFIED)

Objective: turn the verified dependency graph, evidence, and safety analysis
into an explainable preflight assessment of dependency exposure before a
specified hypothetical source-block reorganization.

#### Implemented in this branch
- `analyzeDependencyRiskPreflight` consumes a graph and an explicit scenario.
- Reuses the established reorganization impact engine; does not duplicate or
  weaken its conservative propagation rules.
- Reports confirmed dependency exposure separately from uncertain evidence.
- Surfaces missing/unregistered blocks, missing parent references, and
  uncertainty reasons as explicit findings.
- Assessment values are `EXPOSURE_IDENTIFIED`,
  `NO_EXPOSURE_OBSERVED`, and `INCOMPLETE`; no arbitrary numeric risk score
  or `SAFE` label is emitted.
- Findings, impacted blocks, and dependency references are deterministically
  ordered. Scenario assumptions and limitations accompany each report.

#### Acceptance
- [x] Every reported dependency exposure retains source/dependent refs,
      evidence status, and message identifier.
- [x] Confirmed and uncertain dependency paths are never conflated.
- [x] Missing graph/evidence inputs produce explicit INCOMPLETE results.
- [x] Preflight uses the existing reorganization analysis for impacted blocks
      and dependencies.
- [x] No arbitrary scalar risk score or protocol-safety guarantee is emitted.
- [x] Identical recorded inputs produce deterministic reports.
- [x] Tests cover direct and multi-hop cross-chain exposure, uncertain and
      conflicting evidence, missing graph data, cyclic dependencies, and
      empty scenarios.
- [x] Add independent scenario fixtures and operator-facing usage guidance.
- [x] Final CI and scope review passed for the implementation commit.

#### Final CI verification
- Implementation commit: `f50e3eba59e614dad4dc101bd5a24eb77b5070bf`.
- GitHub Actions run: https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51953989788
- Result: SUCCESS — install, typecheck, build, 72 tests across 8 files, and
  synthetic benchmark smoke tests all passed.

### Scope
This is a hypothetical graph exposure assessment, not a prediction that a
reorganization will occur, a protocol safety verdict, or a recommendation to
intervene. `NO_EXPOSURE_OBSERVED` does not mean SAFE. Output is bounded by
the completeness and correctness of the supplied graph/evidence.

### M6 — Prediction & Recovery Intelligence (VERIFIED)

Objective: derive evidence-bounded conditional projections and read-only
recovery guidance from verified M5 dependency-risk and preflight outputs.

#### Implemented in this branch
- Convert M5 preflight reports into conditional projections:
  `CONDITIONAL_IMPACT`, `NO_EXPOSURE_OBSERVED`, or `UNRESOLVED`.
- Preserve source scenario ID, evidence completeness, affected block refs,
  confirmed/uncertain dependency counts, assumptions, and limitations.
- Generate recovery checklists limited to re-observation, dependency replay,
  message-evidence revalidation, missing-evidence recollection, and reassessment.
- Compare alternative scenarios by explicit evidence/impact counts in stable
  scenario-ID order; no probability or risk score is calculated.

#### Acceptance
- [x] Every projection references its source preflight scenario and preserves
      its evidence completeness.
- [x] Unknown or incomplete evidence produces UNRESOLVED, never a definitive
      conditional impact claim.
- [x] Conditional impact statements are explicitly dependent on the supplied
      hypothetical scenario.
- [x] Recovery guidance is read-only and contains no transaction or protocol
      intervention.
- [x] Alternative scenarios are compared using explicit evidence and impact
      counts without ranking by probability or severity.
- [x] Tests cover confirmed exposure, incomplete evidence, no observed
      exposure, alternative scenarios, and duplicate IDs.
- [x] Operator guidance and prediction boundaries are documented.
- [x] Final CI and scope review passed for the implementation commit.

#### Final CI verification
- Implementation commit: `bdb8a7237abea1e20560e97e1a0e8ffa093aefb8`.
- GitHub Actions run: https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51954323563
- Result: SUCCESS — install, typecheck, build, 77 tests across 9 files, and
  benchmark smoke tests all passed.

#### Final verification
- PR #9 merged to `main` as commit `5ca257e0be9d8310d8a85e314b5ecc51c6d3ab8c`.
- GitHub Actions run `51954407546`: SUCCESS — install, typecheck, build,
  77 tests across 9 files, and benchmark smoke tests passed.

#### Scope
M6 does not estimate probability or timing of reorganization, forecast
canonical chain state, or claim protocol safety/finality. The output inherits
all limitations of the source M5 preflight and supplied graph evidence.

### M7 — Simulation & Resilience Testing (VERIFIED)

Objective: validate M5 risk/preflight and M6 conditional recovery behavior
against controlled, repeatable multi-chain fault and reorganization scenarios.

#### Implemented in this branch
- Deterministic in-memory scenario runner consumes immutable graph snapshots.
- Fault injection can remove a targeted block observation or alter a targeted
  dependency evidence status to UNKNOWN, INCOMPLETE, or CONFLICTING.
- Each simulation executes the M5 preflight and M6 recovery projection.
- Outputs retain scenario IDs, fault definitions, input counts, evidence
  completeness, impacted blocks, and conditional recovery guidance.
- Alternative scenarios are compared using explicit impact/evidence counts
  with deterministic scenario ordering.
- Fault injection mutates only a simulation copy, never the source graph.

#### Acceptance
- [x] Baseline scenario produces a conditional impact projection.
- [x] Missing block evidence produces UNRESOLVED/INCOMPLETE.
- [x] Uncertain dependency evidence does not propagate as confirmed.
- [x] Source graph remains unchanged after injected faults.
- [x] Scenario order does not change deterministic simulation results.
- [x] Invalid scenario IDs and fault targets are rejected.
- [x] Simulation usage and limitations are documented.
- [x] Conflicting dependency evidence remains unresolved and is never treated
      as confirmed propagation.
- [x] Parent-chain reorganization scenarios propagate through confirmed
      cross-chain dependencies in the deterministic graph model.
- [x] Combined observation loss and dependency uncertainty remain explicitly
      INCOMPLETE/UNRESOLVED.
- [x] Final CI and scope review passed.

#### Final verification
- PR #10 merged to `main` as commit `0f79b9bb5e20416dc5b96f2f89c4a150d1e95a66`.
- GitHub Actions run `51954764076`: SUCCESS — install, typecheck, build,
  87 tests across 10 files, and benchmark smoke tests passed.

#### Scope
M7 provides controlled in-memory fault injection, not a live multi-node
chaos-testing network. It does not estimate event probabilities, control
sequencers, submit transactions, or establish protocol validity, canonicality,
or finality.

### M8 — Public Observatory, Resilience Passport & Developer API (VERIFIED)

Objective: deliver a versioned public-safe Resilience Passport, a read-only
Developer API, and a browser-based Observatory presentation.

#### Delivered
- Versioned `SIO_RESILIENCE_PASSPORT` schema v1.0.0 generated from M5
  preflight and M6 conditional recovery reports.
- Passport preserves subject chains/blocks, scenario provenance, evidence
  completeness, confirmed/uncertain exposure counts, findings references,
  conditional projection, guidance, assumptions, and limitations.
- No arbitrary reliability score or unsupported SAFE label is exposed.
- Read-only HTTP API supports health, passport list, chain filtering,
  deterministic ordering, bounded pagination, and passport detail.
- GET/HEAD-only surface; write methods return 405; invalid queries return 400;
  missing records/routes return 404.
- Public browser dashboard renders passport data, chain filtering, evidence,
  assumptions, and limitations using text-only DOM insertion.
- External same-origin assets and restrictive Content Security Policy.
- Startup validates the configured versioned passport dataset and binds to
  localhost by default.
- OpenAPI 3.1 contract and local operation/security documentation.

#### Acceptance
- [x] Passport schema is explicitly versioned.
- [x] Public passport retains evidence provenance, uncertainty, assumptions,
      and limitations.
- [x] No unsupported reliability score, SAFE label, or finality claim is emitted.
- [x] Read-only list/detail HTTP API is implemented and tested.
- [x] Pagination and chain filtering are deterministic and bounded.
- [x] Browser Observatory presentation is implemented and served by the API.
- [x] OpenAPI contract describes the v1 read-only resources.
- [x] Tests cover passport creation, schema, defensive copies, filtering,
      pagination, invalid input, and HTTP behavior.
- [x] Code-level security/privacy review completed: no write routes, no
      credential handling, safe text rendering, restrictive CSP, no-store
      responses, and localhost default binding.
- [x] Production deployment requirements and publication limitations are
      documented; no public hosting or live data ingestion is claimed.
- [x] Final CI and scope review passed.

#### Final verification
- PR #11 implementation head: `a6259297626195c302aea197622212e253ca8d5b`.
- GitHub Actions run: https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51955813017
- Result: SUCCESS — install, typecheck, build, 104 tests across 14 files, and
  synthetic graph benchmark smoke test passed.

#### Scope
M8 delivers a runnable read-only Observatory and API reference implementation.
It does not claim public hosting, live RPC ingestion, authenticated publishing,
or production operations. Those deployment/data-pipeline requirements must be
configured and reviewed before external public exposure.

### M9 — Resilience Simulation Network (VERIFIED)

Objective: extend M7 deterministic scenario testing into a repeatable,
multi-node network simulation of observation propagation, partitions,
availability, and divergent observations.

#### Delivered in this implementation
- Discrete-event simulation across configured nodes and directed links.
- Fixed link propagation latency and deterministic event ordering.
- Timestamped observation publication, link outages/restoration, and node
  outages/recovery.
- Multi-hop forwarding with duplicate-delivery suppression.
- Node-local observation histories and explicit per-chain highest-observation
  agreement summaries, preserving conflicting hashes even within one node.
- Conflicting hashes at the same observed height remain visible; no canonical
  hash is selected.
- Delivery, drop, duplicate, and event-log metrics.
- Synthetic 100/500/1,000-node benchmark harness and CI smoke test.

#### Acceptance
- [x] Multi-node directed topology and chain subscriptions are configurable.
- [x] Observation propagation follows configured link latency.
- [x] Link partitions and node outages affect delivery as expected.
- [x] Divergent same-height observations remain distinguishable.
- [x] Duplicate forwarding is suppressed deterministically.
- [x] Identical scenarios produce deterministic reports.
- [x] Invalid topology and unknown event references are rejected.
- [x] Simulation boundaries and assumptions are documented.
- [x] Network-scale synthetic benchmark and CI smoke test are implemented.
- [x] Versioned deterministic scenario export/import archives preserve BigInt block numbers.
- [x] Recovery after partition requires an explicit later observation publication.
- [x] Per-chain convergence considers only online nodes subscribed to that chain.
- [x] Final CI and scope review passed.

#### Final verification
- Final implementation head: `da0ef77f36f0ca4605fb3e6a3b909788327915cc`.
- GitHub Actions run: https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51956496634
- Result: SUCCESS — install, typecheck, build, 114 tests across 15 files,
  graph benchmark, and 100/500/1,000-node network benchmark smoke tests passed.
- Network benchmark on Node v20.20.2, Linux x64: 100 nodes / 99 links
  8.110 ms; 500 / 499 8.263 ms; 1,000 / 999 26.591 ms. These are single-run
  synthetic CI baselines, not production capacity guarantees.

#### Scope
M9 is a discrete-event transport/observation model, not an OP Stack consensus,
sequencer, or protocol simulator. It does not infer canonicality, validity,
safety, or finality from node agreement.

### M10 — Predictive Outcome Intelligence (VERIFIED)

Objective: derive evidence-bounded forecasts and trend intelligence from
validated M9 simulation and timestamped operational observations.

#### Delivered
- Convert M9 network simulation reports into timestamped operational metric
  snapshots (dropped deliveries, offline nodes, divergent/unconverged chains,
  successful deliveries).
- Build deterministic metric histories with source snapshot provenance,
  stable timestamp ordering, and fixed metric definitions.
- Generate one-horizon linear least-squares extrapolations for histories with
  at least three complete, strictly increasing observations.
- Classify trends using explicit caller-declared metric direction and slope
  tolerance; neutral metrics are not labelled adverse.
- Preserve forecast horizon, trend explanation, slope, and empirical residual
  envelope. The envelope is not a statistical confidence interval.
- Incomplete, conflicting, future-dated, duplicate-timestamp, or invalid
  observations block definitive forecasting.
- Add rolling-origin, one-step-ahead backtesting with mean and maximum
  absolute forecast error.
- Add caller-defined forecast error acceptance bounds.
- Add fixed-window mean-shift drift diagnostics with explicit thresholds.
- Summarize deteriorating trends without probability estimates or numeric
  risk scores.

#### Acceptance
- [x] M9 network reports can be converted into timestamped metric snapshots.
- [x] Metric histories are deterministic and preserve source provenance.
- [x] Forecasts require at least three complete observations.
- [x] Metric direction is explicit; neutral metrics are not labelled adverse.
- [x] Future-dated, non-finite, incomplete, conflicting, or duplicate-time
      observations cannot produce a definitive forecast.
- [x] Alternative metric trends are summarized without probability or risk scores.
- [x] Tests cover improving, deteriorating, stable/neutral, incomplete,
      conflicting, duplicate, and future-dated evidence.
- [x] Rolling-origin backtest, error-bound evaluation, and drift diagnostics
      are implemented and tested.
- [x] Forecast methodology, empirical residual limits, backtesting, and drift
      diagnostics are documented.
- [x] Final CI and scope review passed.

#### Final verification
- Core M10 PR #14 merged to `main` as commit
  `2a3696850a35e576ec1b72b32469b1d1538b6f10`.
- Core M10 CI run `51957064380`: SUCCESS — 125 tests across 16 files,
  typecheck, build, and graph/network benchmark smoke tests passed.
- M10 validation enhancement PR #16 merged to `main` as commit
  `fd2b915cd87220772b9c2c74545969fe8c3f985c`.
- Final M10 validation CI run:
  https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51957646903
- Result: SUCCESS — install, typecheck, build, 128 tests across 16 files,
  graph benchmark, and network benchmark smoke tests passed.

#### Scope
M10 forecasts operational metrics from supplied histories using linear
extrapolation, rolling-origin backtesting, and transparent drift diagnostics.
It does not estimate event probabilities, predict reorganization occurrence,
forecast canonical chain state, or establish protocol safety, validity,
canonicality, or finality. Synthetic simulation data is not production
historical evidence.

### M11 — Open Standard & External Integrations (VERIFIED)

Objective: establish a versioned, deterministic evidence interchange standard
and a read-only adapter contract for external ecosystem integrations.

#### Implemented
- SIO Evidence Bundle v1.0.0 envelope for block, endpoint-observation, and
  dependency evidence.
- JSON Schema published at `schemas/sio-evidence-bundle-v1.schema.json`.
- BigInt-safe decimal block-number serialization and deterministic canonical
  ordering of blocks, dependencies, observations, and limitations.
- Strict import validation for schema version, provenance, timestamps, block
  references, message identifiers, endpoint observations, and evidence status.
- Endpoint provenance is sanitized; query strings/fragments are omitted and
  embedded credentials are rejected.
- Read-only `EvidenceSourceAdapter` interface and registry with stable IDs,
  versions, declared capabilities, request range validation, bundle
  validation, and provenance matching.
- Reference `RpcObservationEvidenceAdapter` collects bounded block ranges
  from HTTP(S) endpoints, checks chain identity and block height, and retains
  observed, missing, and error responses separately.
- Independent JavaScript reference consumer validates the v1 fixture without
  importing the SIO implementation.

#### Acceptance
- [x] Versioned interchange envelope and JSON Schema are published.
- [x] Block numbers round-trip safely without JavaScript number precision loss.
- [x] Import/export is deterministic and preserves endpoint provenance and
      evidence status.
- [x] Unknown schema versions and malformed nested payloads are rejected.
- [x] Adapter registry enforces unique IDs and provenance consistency.
- [x] Adapter contract exposes read-only capabilities only.
- [x] Request chain selection and block ranges are validated.
- [x] Reference RPC adapter preserves endpoint disagreement and errors.
- [x] Independent consumer conformance fixture validates the v1 bundle.
- [x] Tests cover deterministic round-trip, malformed bundles, endpoint
      provenance, duplicate adapters, invalid ranges, and external consumption.
- [x] Standard and external adapter integration guidance are documented.
- [x] Independent reference consumer conformance and final scope review passed.

#### Final CI verification
- Final implementation commit: `3ab9edbdb65554a194ff1a84f7aa0da30c5a1c24`.
- GitHub Actions run: https://github.com/georgiosdalia-sys/superchain-interop-observatory/actions/runs/51958450371
- Result: SUCCESS — install, typecheck, build, 148 tests across 20 files,
  graph benchmark smoke tests, and resilience network benchmark smoke tests.

#### Scope
M11 provides an open data contract, a reference JSON-RPC adapter, an adapter
SDK, and an independently executed reference consumer. It does not claim that
third-party providers have already integrated or certified compatibility.
Bundles are evidence containers, not protocol proofs. Third-party
certification and additional provider integrations remain future work.

### M12 — Full Public Outcome Assurance Infrastructure (IN_PROGRESS)

Objective: package the Observatory, Developer API, Resilience Passports,
open evidence standard, and adoption proposal as a hardened, deployable
public outcome-assurance service.

#### Implemented in this branch
- Non-root multi-stage Node.js production Docker image.
- Hardened Compose deployment with read-only filesystem, dropped Linux
  capabilities, no-new-privileges, bounded resources, and loopback ingress.
- Health and readiness endpoints, including loaded passport and outcome-report counts.
- Versioned public Outcome Report v1.0.0 schema, runtime validation, and read-only list/detail API.
- Browser Observatory displays configured Outcome Reports with evidence status, assumptions, and limitations.
- Consistent response security headers and correct HEAD semantics.
- Container smoke workflow builds and runs the image, then verifies health,
  readiness, and the public API.
- Tag-triggered release-readiness workflow validates tests, build, and image.
- Production deployment/runbook documentation.
- Security and privacy baseline, dataset publication controls, and explicit
  launch gates.
- Ecosystem adoption proposal with pilot phases, governance principles,
  success measures, risks, and requested next step.

#### Acceptance
- [x] Public Observatory and Developer API have a deployable server package.
- [x] Resilience Passport, Evidence Bundle, and public Outcome Report schemas are versioned.
- [x] Outcome Report list/detail API, pagination, metric filtering, and validation are tested.
- [x] Browser Observatory renders Outcome Reports using text-only DOM insertion.
- [x] OpenAPI contract describes the public Outcome Report resources.
- [x] Production image runs as non-root and includes a health check.
- [x] Compose deployment uses read-only filesystem and least-privilege
      container settings.
- [x] Health/readiness endpoints and security headers are tested.
- [x] CI builds and smoke-tests the production container.
- [x] Release readiness workflow validates tagged builds.
- [x] Deployment, operations, security, and privacy guidance are documented.
- [x] Ecosystem adoption proposal is published.
- [ ] Deploy to an explicitly selected public hosting target with TLS,
      domain, rate limiting, monitoring, and an accountable operator.
- [ ] Complete deployment-specific independent security/privacy review.
- [ ] Record public launch approval and operational ownership.

#### Scope
The repository is deployment-ready but is not yet running as a live public
service. A public deployment requires the owner's hosting target, domain/TLS,
operational owner, publication policy, and review approval. These are not
assumed or provisioned by this repository. No public launch or partnership is
claimed.
