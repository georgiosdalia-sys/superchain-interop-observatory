Superchain Interop Observatory (SIO)

Independent, read-only observability and safety analysis for native OP Stack interoperability across the Superchain.

«Status: Early research and development. SIO is not a production verifier, consensus client, Supervisor, bridge, or source of protocol finality.»

Overview

Native OP Stack interoperability introduces cross-chain message dependencies between blocks. Understanding these dependencies, their safety implications, and the potential impact of a reorganization requires more than inspecting isolated transactions.

The Superchain Interop Observatory aims to make these relationships inspectable and reproducible.

SIO is an independent observer designed to collect evidence, reconstruct cross-chain dependency relationships, evaluate explicitly defined safety views, and produce explainable incident reports.

Core Objectives

- Dependency Graph Reconstruction: Model blocks and cross-chain message relationships as a dependency graph.
- Safety-State Analysis: Evaluate dependencies against explicitly defined safety views.
- Reorganization Impact Analysis: Identify downstream dependencies potentially affected by a source-chain reorganization.
- Deterministic Incident Replay: Reproduce analysis from recorded observations.
- Evidence-Based Reporting: Provide traceable evidence, assumptions, and limitations behind every result.

Architecture

The system is organized into five logical layers:

1. Multi-Chain Data Ingestion
2. Dependency Graph Engine
3. Safety Analysis Engine
4. Incident and Risk Intelligence
5. Operator Evidence and Reporting

These represent architectural boundaries, not a claim that every component is already implemented.

Safety Principles

SIO is designed to remain strictly read-only.

It does not:

- Submit transactions or sign messages.
- Replace OP Stack nodes, the Interop Supervisor, derivation, or consensus.
- Establish protocol validity, canonicality, or finality independently.
- Claim cryptographic proof generation without an implemented and verified proof system.
- Treat agreement between RPC providers as proof of canonical chain state.

Missing, inconsistent, or insufficient evidence must result in an explicit UNKNOWN or INCONCLUSIVE state rather than an unsupported safety conclusion.

Engineering Principles

- Evidence and provenance attached to conclusions.
- Deterministic analysis when inputs are fixed.
- Conservative handling of missing or conflicting data.
- Explicit separation between observations, derived results, and assumptions.
- Reproducible tests and benchmarks.
- Read-only operation by default.

OP Stack Specification Alignment

Implementation decisions must be checked against the relevant OP Stack specifications:

- "Interop Overview" (https://specs.optimism.io/interop/overview.html)
- "Interop Messaging" (https://specs.optimism.io/interop/messaging.html)
- "Dependency Set" (https://specs.optimism.io/interop/dependency-set.html)
- "Supervisor" (https://specs.optimism.io/interop/supervisor.html)
- "Derivation" (https://specs.optimism.io/interop/derivation.html)

Specifications can evolve. SIO must document the assumptions and network configuration used in each analysis.

Development Roadmap

- M0: Architecture, domain model, threat model, and invariants.
- M1: Dependency graph core and synthetic test fixtures.
- M2: Cross-chain evidence ingestion and validation.
- M3: Deterministic replay and reorganization-impact analysis.
- M4: Safety-state analysis and incident reporting.
- M5: Dependency Risk Intelligence & Preflight (VERIFIED).
- M6: Prediction & Recovery Intelligence (VERIFIED).
- M7: Simulation & Resilience Testing (VERIFIED).
- M8: Public Observatory, Resilience Passport & Developer API (VERIFIED).
- M9: Resilience Simulation Network (VERIFIED).
- M10: Predictive Outcome Intelligence (VERIFIED).
- M11: Open Standard & External Integrations (VERIFIED).
- M12: Full Public Infrastructure and ecosystem adoption (IN_PROGRESS).

Performance and Correctness Goals

The project will evaluate its implementation using measurable criteria:

- Block and message processing throughput.
- Detection latency.
- Reorganization impact accuracy.
- Graph scalability.
- False-positive and false-negative behavior.
- Deterministic replay consistency.
- RPC endpoint disagreement and evidence completeness.

No performance or correctness claim will be made without supporting measurements.

Current Status

The repository has progressed through the dependency graph, evidence, safety,
risk/preflight, prediction/recovery, controlled simulation, public Observatory,
and multi-node simulation foundations.

M5–M11 are VERIFIED at their documented scopes. M12 (Full Public
Infrastructure and ecosystem adoption) is in progress; public Outcome Report APIs, the browser Observatory, and deployable operations are being packaged. The project remains read-only and does not claim independent protocol finality.

Features will be marked complete only after implementation and testing in this repository.

Contributing

Specification reviews, technical feedback, reproducible test cases, and bug reports are welcome.

Please include the relevant network, block identifiers, specification assumptions, and evidence sources when reporting interoperability behavior.

License

MIT License.


Read-only Multi-RPC Block Observations
--------------------------------------

The public API can collect a specific block from multiple independently configured RPC endpoints:

`GET /api/v1/block-observations?chainId=10&block=latest`

Configure trusted endpoints in the deployment environment with
`SIO_OBSERVATION_CHAINS_JSON`, a JSON array shaped like:

```json
[
  {
    "chainId": "10",
    "configurationVersion": "op-mainnet-rpc-v1",
    "endpoints": [
      { "id": "provider-a", "url": "https://rpc-provider-a.example" },
      { "id": "provider-b", "url": "https://rpc-provider-b.example" }
    ]
  }
]
```

The API accepts decimal or hexadecimal chain IDs and `latest`, `safe`,
`finalized`, decimal block heights, or hexadecimal block heights. It queries
only endpoints explicitly configured by the operator; callers cannot supply
RPC URLs. Results preserve each endpoint response and classify agreement,
disagreement, partial availability, or unavailability. Agreement is not proof
of canonicality, validity, safety, or finality. No endpoint configuration
means the API returns an explicit unavailable response rather than fabricating
evidence. Use independently operated providers where possible; multiple URLs
backed by the same infrastructure are not independent sources.
