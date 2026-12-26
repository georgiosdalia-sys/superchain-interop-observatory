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

## 8. M5: Validation and Benchmarking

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


## M5 — IN_PROGRESS

M4 has been merged into `main`. M5 validation and benchmarking now begins
from the verified M4 baseline.

Initial work sequence:
1. Establish controlled, documented test fixtures and environment assumptions.
2. Add deterministic replay checks for identical recorded graph and evidence
   inputs, including stable report serialization.
3. Add integration scenarios for endpoint disagreement, incomplete evidence,
   and reorganization impact where the current architecture supports them.
4. Build reproducible synthetic benchmark datasets for graph construction,
   dependency traversal, and reorganization impact analysis.
5. Measure runtime and memory under recorded Node.js and hardware conditions.
6. Assess false-positive and false-negative behavior against explicit fixtures,
   then document limitations and results.

Verified implementation evidence (branch commit `ab6118f304de5487669820637a6f13ec116f491c`; GitHub Actions run `51951918248`, completed successfully):
- Added deterministic replay coverage for reordered graph/evidence insertion;
  the comparison uses BigInt-safe JSON serialization.
- Added a mocked two-endpoint fixture that returns different hashes at the
  same block height. The RPC client preserves both observations; this fixture
  does not assert which endpoint is canonical.
- Added a standalone synthetic graph benchmark for graph construction,
  strongly connected components, and reorganization impact. It records
  Node.js/platform metadata, elapsed time, heap deltas, and result counts.
- Added benchmark usage/limitations documentation and a CI smoke run at
  1,000, 5,000, and 10,000 blocks.

False-positive / false-negative assessment boundary:
- Added explicit M5 positive and conflict controls: a fully evidenced safe
  dependency chain remains SUPPORTED; a conflicting source observation is
  INCONCLUSIVE and its dependent is not promoted to SUPPORTED.
- Existing fixtures exercise conservative rejection of missing observations,
  conflicting provider labels, incomplete/unknown evidence, non-canonical
  blocks, and unsupported dependency propagation.
- These fixtures are useful false-positive controls: uncertainty is not
  promoted to positive support, and a dependency cycle alone is not marked
  unsafe.
- A measured false-negative rate cannot be claimed from synthetic fixtures
  alone. That requires an independently labelled ground-truth corpus with
  representative protocol cases; this repository does not yet contain one.

Recorded benchmark baseline (GitHub Actions, Node.js v20.20.2, Linux x64,
2026-12-26 13:02:57 UTC; single pass):
- 1,000 blocks / 999 dependencies: build 18.208 ms; SCC 7.300 ms;
  reorg impact 13.754 ms.
- 5,000 blocks / 4,999 dependencies: build 58.008 ms; SCC 24.070 ms;
  reorg impact 51.513 ms.
- 10,000 blocks / 9,999 dependencies: build 77.438 ms; SCC 42.152 ms;
  reorg impact 118.485 ms.
- Each fixture reported zero missing parent references, all generated blocks
  impacted, and COMPLETE reorg analysis.
- These are single-run shared-runner baselines, not performance guarantees.
  Heap deltas are GC-sensitive; one negative delta was observed and is not
  interpreted as negative allocation. Details are in benchmarks/README.md.

Latest CI verification:
- Install, typecheck, build, all 47 tests, and synthetic benchmark smoke runs
  at 1,000, 5,000, and 10,000 blocks passed on the latest branch commit.

Acceptance decision and explicit limits:
- The agreed M5 fixture/replay/benchmark scope is implemented and passes CI.
  Endpoint disagreement is validated with mocked RPC responses; reorg and
  incomplete-evidence behavior is covered by deterministic graph fixtures.
  These are controlled tests, not a live multi-node end-to-end protocol test.
- False-positive controls are explicit. A numerical false-negative rate is
  not measurable from this synthetic fixture set; an independently labelled
  ground-truth corpus is future work and is not claimed by this milestone.
- Benchmark values are single-pass shared-runner baselines, not production
  performance guarantees. Heap deltas remain GC-sensitive.
- No full OP Stack Supervisor/Verifier, canonicality, finality, or
  data-availability verification is claimed.

## M5 acceptance evidence matrix — final CI pending

The following matrix maps each Section 8 acceptance criterion to an executable
test, benchmark output, or explicit documented boundary.

- [x] Controlled integration environment: local loopback HTTP JSON-RPC servers
      with ephemeral ports and deterministic responses
      (`src/evidence/rpc-client.integration.test.ts`).
- [x] Test inputs and environment configuration documented in
      `benchmarks/README.md`; CI pins Node.js 20 on ubuntu-latest.
- [x] Deterministic replay: reordered graph/evidence inputs compare stable,
      BigInt-safe serialized reports (`src/safety/safety-analysis.test.ts`).
- [x] Graph construction throughput: repeated benchmark phase
      (`benchmarks/graph-benchmark.mjs`).
- [x] Dependency traversal latency: indexed, deterministic
      `DependencyGraph.getReachableBlocks` plus repeated benchmark phase.
- [x] Reorganization impact performance: repeated benchmark phase.
- [x] Memory consumption: process high-water RSS via
      `process.resourceUsage().maxRSS`; per-phase heap deltas are separately
      labelled observational, not peak memory.
- [x] Endpoint disagreement: local two-server integration test and existing
      mocked RPC fixture preserve both endpoint-labelled observations.
- [x] Evidence completeness: reorg impact fixtures cover complete, missing,
      unknown, incomplete, and conflicting evidence.
- [x] False-positive/negative behavior assessed against defined fixtures:
      positive and conflict classification controls plus conservative unknown
      and incomplete-evidence cases. A numerical false-negative rate is not
      claimed without an independently labelled ground-truth corpus.
- [x] Reproducibility methodology: one warm-up and three measured runs per
      size, median plus individual samples, deterministic synthetic inputs.
- [x] Performance methodology includes Node.js, platform, architecture,
      workload sizes, dependency counts, timing samples, and process peak RSS.
- [x] Known limitations are published in benchmark and milestone documentation.

The controlled integration test uses real local HTTP request/response handling
but does not emulate a live multi-node OP Stack network. The benchmark is
synthetic and in-process; process peak RSS is a whole-process high-water mark,
not an isolated per-phase peak. False-negative rates are not statistically
measured. No production performance, protocol validity, canonicality, finality,
or data-availability verification claims are made.

**M5 status: IN_PROGRESS until CI passes on the final implementation and
evidence commit.** Once verified, M5 can be closed and M6 may begin.
