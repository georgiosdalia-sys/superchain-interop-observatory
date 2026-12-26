# Resilience Simulation Network

M9 extends deterministic scenario testing into a discrete-event, multi-node
observation network. It models directed links, fixed propagation latency,
partitions, node availability, and independently observed chain heads.

## Scenario model

A scenario defines:
- Nodes and the chain IDs each node is configured to observe.
- Directed links with non-negative fixed latency.
- Timestamped events to publish an observation, take a node/link offline,
  or restore it.
- Unique stable IDs for nodes, links, and events.

The event engine processes actions by simulation time and stable insertion
order. Observation deliveries are checked against link and destination-node
availability at delivery time. A node forwards a received observation across
its available outbound links, while duplicate delivery is prevented.

## Example

```ts
import { runResilienceNetworkSimulation } from
  "../src/simulation/network/resilience-network.js";

const report = runResilienceNetworkSimulation({
  id: "regional-partition",
  description: "Exercise observation propagation during a link outage",
  nodes: [
    { id: "node-a", chainIds: ["10"] },
    { id: "node-b", chainIds: ["10"] },
    { id: "node-c", chainIds: ["10"] },
  ],
  links: [
    { id: "a-b", from: "node-a", to: "node-b", latencyMs: 20 },
    { id: "b-c", from: "node-b", to: "node-c", latencyMs: 30 },
  ],
  events: [
    {
      id: "publish-head",
      atMs: 0,
      type: "PUBLISH_OBSERVATION",
      nodeId: "node-a",
      observation: {
        chainId: "10",
        blockNumber: 123n,
        blockHash: "0x...",
      },
    },
    {
      id: "partition",
      atMs: 25,
      type: "SET_LINK_STATE",
      linkId: "b-c",
      online: false,
    },
  ],
});
```

## Outputs

The report includes node-local observation sets, final link/node states,
delivery/drop/duplicate metrics, deterministic event log, and per-chain
highest-observation agreement summaries. Distinct hashes at the same highest
observed height remain visible; no hash is selected as canonical.

## Boundaries

This is a deterministic transport and observation-propagation model, not an
OP Stack consensus, sequencer, or protocol simulator. It uses fixed latency
and does not model bandwidth, packet jitter, authentication, cryptographic
proofs, or automatic replay after outages. Node agreement does not establish
canonicality, validity, safety, or finality.

## Benchmark

Run `npm run benchmark:network` to build and measure deterministic linear
observation networks at 100, 500, and 1,000 nodes. The benchmark reports
elapsed wall-clock time, topology size, delivered-node count, scheduled and
successful deliveries, drops, convergence, and Node/platform metadata.
CI runs the same harness as a smoke test. These are synthetic single-run
baselines on shared CI runners, not production capacity guarantees.

## Replay fixtures and recovery

Use `serializeResilienceNetworkScenario` to export a stable JSON fixture;
bigint block numbers are encoded as decimal strings. Use
`deserializeResilienceNetworkScenario` to validate and restore the fixture
before replay. Identical fixtures produce identical simulation reports.

A restored link does not retroactively deliver observations dropped during an
outage. The scenario must explicitly publish or replay the observation again
after connectivity is restored. This behavior is tested and documented.


## Scenario archive and replay

Use `serializeResilienceNetworkScenario` to create a stable JSON archive with
schema version `1.0.0`. Nodes, links, chain subscriptions, and events are
normalized into deterministic order; BigInt block numbers are encoded as
decimal strings. `deserializeResilienceNetworkScenario` validates the archive,
restores BigInt values, and validates topology/event references before returning
a runnable scenario.

A restored scenario can be passed directly to
`runResilienceNetworkSimulation`; identical archived inputs reproduce the
same report.

## Recovery after a partition

The simulator does not silently replay observations missed during an outage.
After a link is restored, a later observation publication is propagated across
the restored path. This behavior is explicit and tested so a network partition
cannot be mistaken for automatic catch-up.
