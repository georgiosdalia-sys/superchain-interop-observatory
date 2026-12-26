# Prediction & Recovery Intelligence

M6 converts a completed M5 dependency-risk preflight report into a conditional
impact projection and read-only recovery checklist.

## Example

```ts
import {
  projectRecoveryScenario,
  compareRecoveryScenarios,
} from "../src/recovery/prediction-recovery.js";

const projection = projectRecoveryScenario(preflightReport);
const comparison = compareRecoveryScenarios([
  projection,
  alternativeProjection,
]);
```

## Projection states

| State | Meaning |
|---|---|
| `CONDITIONAL_IMPACT` | If the supplied hypothetical reorganization occurs, the graph-derived impacted blocks/dependencies are the conditional impact set. |
| `NO_EXPOSURE_OBSERVED` | No confirmed exposure was found in the complete supplied graph view. This is not a SAFE verdict. |
| `UNRESOLVED` | Missing or uncertain evidence prevents a complete projection. |

## Recovery guidance

Guidance is deliberately limited to read-only operational evidence work:
re-observe affected chains, replay affected dependencies, revalidate message
evidence, recollect missing evidence, and reassess the safety view after new
evidence is available. It does not submit transactions, sign messages, control
sequencers, or intervene in protocol operation.

## Comparing scenarios

Alternative projections are compared by evidence completeness and explicit
counts of affected blocks and confirmed/uncertain dependencies. The comparison
is a descriptive table sorted by scenario ID, not a severity ranking,
probability estimate, or selection of the most likely scenario.

## Prediction boundary

M6 makes conditional statements of the form "if this supplied scenario occurs,
then this graph-derived impact set follows from the recorded evidence." It
does not estimate the probability or timing of a reorganization, forecast
canonical chain state, or claim protocol safety/finality. Results inherit the
limitations of the source M5 preflight and its graph evidence.
