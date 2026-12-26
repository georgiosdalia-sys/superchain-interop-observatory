# Resilience Simulation & Testing

M7 runs deterministic in-memory fault-injection scenarios against recorded
dependency graph snapshots and evaluates their M5 preflight and M6 conditional
recovery outcomes.

## Supported faults

- `REMOVE_BLOCK_EVIDENCE`: removes one block from the simulation copy while
  preserving dependency references, exercising missing-evidence handling.
- `ALTER_DEPENDENCY_EVIDENCE`: changes one identified dependency's evidence
  status (for example to UNKNOWN, INCOMPLETE, or CONFLICTING) in the simulation
  copy, exercising conservative propagation.

Faults never mutate the caller's source graph or stored snapshot.

## Example

```ts
import { runResilienceSimulation } from "../src/simulation/resilience-simulation.js";

const report = runResilienceSimulation([
  {
    id: "baseline",
    description: "Recorded evidence without injected faults",
    graph: graph.snapshot(),
    hypotheticalReorgedBlocks: [sourceBlockRef],
  },
  {
    id: "provider-evidence-loss",
    description: "Simulate loss of a dependent block observation",
    graph: graph.snapshot(),
    hypotheticalReorgedBlocks: [sourceBlockRef],
    faults: [
      { type: "REMOVE_BLOCK_EVIDENCE", block: dependentBlockRef },
    ],
  },
]);
```

## Outputs

Each result contains the scenario ID, applied faults, graph input counts,
M5 preflight report, and M6 conditional recovery projection. A comparison
report lists alternative scenarios by stable scenario ID and descriptive
impact/evidence counts.

## Boundaries

This is deterministic in-memory simulation over supplied graph snapshots. It
is not a live multi-node test network, production chaos-testing environment,
or forecast of future chain behavior. It does not infer probabilities, control
sequencers, sign or submit transactions, or establish protocol validity,
canonicality, or finality.
