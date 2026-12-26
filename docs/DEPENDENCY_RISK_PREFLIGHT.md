# Dependency Risk Preflight

The preflight API evaluates the graph exposure of an explicitly supplied,
hypothetical source-block reorganization. It does not predict whether the
reorganization will happen.

## Example

```ts
import { analyzeDependencyRiskPreflight } from "../src/risk/dependency-risk-preflight.js";

// graph must already contain the relevant block and dependency evidence.
const report = analyzeDependencyRiskPreflight(graph, {
  id: "operator-review-001",
  description: "Assess graph exposure if this source block is reorganized",
  hypotheticalReorgedBlocks: [sourceBlockRef],
});

console.log(report.assessment);
console.log(report.findings);
console.log(report.impactedBlocks);
```

## Assessment meanings

| Assessment | Meaning |
|---|---|
| `EXPOSURE_IDENTIFIED` | At least one confirmed dependency intersects the hypothetical impact set. |
| `NO_EXPOSURE_OBSERVED` | No confirmed dependency exposure was found in the supplied, complete graph view. This is **not** a SAFE verdict. |
| `INCOMPLETE` | Missing blocks, parent references, unregistered inputs, or uncertain/conflicting dependency evidence prevents a complete assessment. |

Confirmed dependency edges can propagate the impact set. Uncertain edges
remain visible as findings but do not propagate as if confirmed. Missing
evidence is never silently treated as absence of risk.

## Report contents

Every report includes:
- Scenario ID and description.
- Hypothetical reorg input blocks.
- Impacted blocks.
- Confirmed and uncertain dependency edges with message identifiers.
- Findings and explicit uncertainty reasons.
- Evidence-completeness state and deterministic counts.
- Assumptions and limitations.

## Boundaries

This report is graph-based preflight intelligence only. It is not a prediction
of future chain state, protocol safety or finality proof, a numeric risk score,
or an instruction to submit, sign, or intervene in transactions. Its
conclusions are bounded by the supplied graph and evidence.
