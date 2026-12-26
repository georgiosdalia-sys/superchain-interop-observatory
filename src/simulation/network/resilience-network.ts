export interface SimulationNetworkNode {
  id: string;
  chainIds: readonly string[];
}
export interface SimulationNetworkLink {
  id: string;
  from: string;
  to: string;
  latencyMs: number;
}
export interface NetworkObservation {
  chainId: string;
  blockNumber: bigint;
  blockHash: `0x${string}`;
}
export type NetworkSimulationEvent =
  | { id: string; atMs: number; type: "PUBLISH_OBSERVATION"; nodeId: string; observation: NetworkObservation }
  | { id: string; atMs: number; type: "SET_LINK_STATE"; linkId: string; online: boolean }
  | { id: string; atMs: number; type: "SET_NODE_STATE"; nodeId: string; online: boolean };

export interface ResilienceNetworkScenario {
  id: string;
  description: string;
  nodes: readonly SimulationNetworkNode[];
  links: readonly SimulationNetworkLink[];
  events: readonly NetworkSimulationEvent[];
}

export interface NodeObservationState {
  nodeId: string;
  chainIds: string[];
  online: boolean;
  observations: Array<{
    chainId: string;
    blockNumber: string;
    blockHash: string;
    originNodeId: string;
    receivedAtMs: number;
  }>;
}
export interface ChainNetworkConvergence {
  chainId: string;
  highestObservedBlockNumber: string | null;
  onlineNodeCount: number;
  nodesWithHighestObservation: string[];
  distinctHighestHashes: string[];
  converged: boolean;
}
export interface NetworkSimulationReport {
  scenarioId: string;
  description: string;
  durationMs: number;
  nodeStates: NodeObservationState[];
  linkStates: Array<{ linkId: string; online: boolean }>;
  convergence: ChainNetworkConvergence[];
  deliveryMetrics: {
    scheduledDeliveries: number;
    successfulDeliveries: number;
    droppedDeliveries: number;
    duplicateDeliveriesPrevented: number;
  };
  eventLog: Array<{ atMs: number; eventId: string; outcome: string }>;
  assumptions: string[];
  limitations: string[];
}

interface QueuedAction {
  atMs: number;
  order: number;
  eventId: string;
  run: () => void;
}

interface StoredObservation {
  chainId: string;
  blockNumber: bigint;
  blockHash: `0x${string}`;
  originNodeId: string;
  receivedAtMs: number;
}

function observationKey(observation: NetworkObservation, origin: string): string {
  return [observation.chainId, observation.blockNumber.toString(), observation.blockHash.toLowerCase(), origin].join("|");
}

/**
 * Discrete-event network simulation for controlled observation propagation.
 * It models transport availability and latency, not OP Stack consensus.
 */
export function runResilienceNetworkSimulation(
  scenario: ResilienceNetworkScenario,
): NetworkSimulationReport {
  if (!scenario.id.trim() || !scenario.description.trim()) {
    throw new Error("Scenario ID and description are required");
  }
  const nodeIds = scenario.nodes.map(node => node.id);
  const linkIds = scenario.links.map(link => link.id);
  const eventIds = scenario.events.map(event => event.id);
  if (nodeIds.some(id => !id.trim()) || new Set(nodeIds).size !== nodeIds.length) {
    throw new Error("Node IDs must be non-empty and unique");
  }
  if (linkIds.some(id => !id.trim()) || new Set(linkIds).size !== linkIds.length) {
    throw new Error("Link IDs must be non-empty and unique");
  }
  if (eventIds.some(id => !id.trim()) || new Set(eventIds).size !== eventIds.length) {
    throw new Error("Event IDs must be non-empty and unique");
  }

  const nodes = new Map(scenario.nodes.map(node => [node.id, {
    online: true,
    chainIds: new Set(node.chainIds),
    observations: new Map<string, StoredObservation[]>(),
    delivered: new Set<string>(),
  }]));
  const links = new Map(scenario.links.map(link => [link.id, { ...link, online: true }]));
  for (const link of links.values()) {
    if (!nodes.has(link.from) || !nodes.has(link.to)) throw new Error("Link references an unknown node");
    if (link.from === link.to) throw new Error("Self-links are not supported");
    if (!Number.isFinite(link.latencyMs) || link.latencyMs < 0) throw new Error("Link latency must be non-negative");
  }
  for (const node of scenario.nodes) {
    if (node.chainIds.some(chainId => !chainId.trim())) throw new Error("Chain IDs must be non-empty");
    if (new Set(node.chainIds).size !== node.chainIds.length) {
      throw new Error("Chain IDs per node must be unique");
    }
  }
  for (const event of scenario.events) {
    if (!Number.isFinite(event.atMs) || event.atMs < 0) throw new Error("Event time must be non-negative");
    if (event.type === "PUBLISH_OBSERVATION") {
      const node = nodes.get(event.nodeId);
      if (!node) throw new Error("Observation event references an unknown node");
      if (!node.chainIds.has(event.observation.chainId)) throw new Error("Node is not configured for the observation chain");
      if (event.observation.blockNumber < 0n) throw new Error("Block number must be non-negative");
    } else if (event.type === "SET_NODE_STATE" && !nodes.has(event.nodeId)) {
      throw new Error("Node-state event references an unknown node");
    } else if (event.type === "SET_LINK_STATE" && !links.has(event.linkId)) {
      throw new Error("Link-state event references an unknown link");
    }
  }

  const queue: QueuedAction[] = [];
  let order = 0;
  const eventLog: NetworkSimulationReport["eventLog"] = [];
  const metrics = {
    scheduledDeliveries: 0,
    successfulDeliveries: 0,
    droppedDeliveries: 0,
    duplicateDeliveriesPrevented: 0,
  };
  const enqueue = (atMs: number, eventId: string, run: () => void) => {
    queue.push({ atMs, order: order++, eventId, run });
  };
  const outbound = (nodeId: string) => [...links.values()]
    .filter(link => link.from === nodeId)
    .sort((a, b) => a.id.localeCompare(b.id));

  const forward = (
    nodeId: string,
    observation: NetworkObservation,
    originNodeId: string,
    visited: readonly string[],
    atMs: number,
    parentEventId: string,
  ) => {
    for (const link of outbound(nodeId)) {
      if (!link.online || visited.includes(link.to)) continue;
      const nextVisited = [...visited, link.to];
      metrics.scheduledDeliveries++;
      enqueue(atMs + link.latencyMs, parentEventId + ">" + link.id, () => {
        const currentLink = links.get(link.id);
        const target = nodes.get(link.to);
        if (!currentLink?.online || !target?.online) {
          metrics.droppedDeliveries++;
          eventLog.push({ atMs: atMs + link.latencyMs, eventId: parentEventId + ">" + link.id, outcome: "DROPPED_LINK_OR_NODE_UNAVAILABLE" });
          return;
        }
        const key = observationKey(observation, originNodeId);
        if (target.delivered.has(key)) {
          metrics.duplicateDeliveriesPrevented++;
          eventLog.push({ atMs: atMs + link.latencyMs, eventId: parentEventId + ">" + link.id, outcome: "DUPLICATE_PREVENTED" });
          return;
        }
        target.delivered.add(key);
        const stored: StoredObservation = {
          ...observation,
          originNodeId,
          receivedAtMs: atMs + link.latencyMs,
        };
        const existing = target.observations.get(observation.chainId) ?? [];
        existing.push(stored);
        target.observations.set(observation.chainId, existing);
        metrics.successfulDeliveries++;
        eventLog.push({ atMs: atMs + link.latencyMs, eventId: parentEventId + ">" + link.id, outcome: "DELIVERED" });
        forward(link.to, observation, originNodeId, nextVisited, atMs + link.latencyMs, parentEventId + ">" + link.id);
      });
    }
  };

  const orderedEvents = [...scenario.events].sort((a, b) =>
    a.atMs - b.atMs || a.id.localeCompare(b.id),
  );
  for (const event of orderedEvents) {
    enqueue(event.atMs, event.id, () => {
      if (event.type === "SET_LINK_STATE") {
        const link = links.get(event.linkId)!;
        link.online = event.online;
        eventLog.push({ atMs: event.atMs, eventId: event.id, outcome: event.online ? "LINK_ONLINE" : "LINK_OFFLINE" });
      } else if (event.type === "SET_NODE_STATE") {
        const node = nodes.get(event.nodeId)!;
        node.online = event.online;
        eventLog.push({ atMs: event.atMs, eventId: event.id, outcome: event.online ? "NODE_ONLINE" : "NODE_OFFLINE" });
      } else {
        const node = nodes.get(event.nodeId)!;
        if (!node.online) {
          eventLog.push({ atMs: event.atMs, eventId: event.id, outcome: "PUBLISH_REJECTED_NODE_OFFLINE" });
          return;
        }
        const observation = event.observation;
        const key = observationKey(observation, event.nodeId);
        if (!node.delivered.has(key)) {
          node.delivered.add(key);
          const stored: StoredObservation = {
            ...observation,
            originNodeId: event.nodeId,
            receivedAtMs: event.atMs,
          };
          const existing = node.observations.get(observation.chainId) ?? [];
          existing.push(stored);
          node.observations.set(observation.chainId, existing);
        }
        eventLog.push({ atMs: event.atMs, eventId: event.id, outcome: "OBSERVATION_PUBLISHED" });
        forward(event.nodeId, observation, event.nodeId, [event.nodeId], event.atMs, event.id);
      }
    });
  }

  while (queue.length > 0) {
    queue.sort((a, b) => a.atMs - b.atMs || a.order - b.order);
    const action = queue.shift()!;
    action.run();
  }

  const chains = [...new Set(scenario.nodes.flatMap(node => [...node.chainIds]))].sort();
  const nodeStates: NodeObservationState[] = [...nodes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([nodeId, state]) => ({
      nodeId,
      chainIds: [...state.chainIds].sort(),
      online: state.online,
      observations: [...state.observations.values()].flat()
        .sort((a, b) => a.chainId.localeCompare(b.chainId) ||
          (a.blockNumber < b.blockNumber ? -1 : a.blockNumber > b.blockNumber ? 1 : 0) ||
          a.blockHash.localeCompare(b.blockHash) ||
          a.originNodeId.localeCompare(b.originNodeId))
        .map(item => ({
          chainId: item.chainId,
          blockNumber: item.blockNumber.toString(),
          blockHash: item.blockHash,
          originNodeId: item.originNodeId,
          receivedAtMs: item.receivedAtMs,
        })),
    }));

  const convergence: ChainNetworkConvergence[] = chains.map(chainId => {
    const online = nodeStates.filter(node =>
      node.online && node.chainIds.includes(chainId),
    );
    const latest = online.map(node => {
      const observations = node.observations.filter(item => item.chainId === chainId);
      const maxForNode = observations.reduce<bigint>(
        (best, item) => BigInt(item.blockNumber) > best ? BigInt(item.blockNumber) : best,
        -1n,
      );
      return {
        nodeId: node.nodeId,
        latestBlockNumber: maxForNode,
        latestHashes: [...new Set(observations
          .filter(item => BigInt(item.blockNumber) === maxForNode)
          .map(item => item.blockHash.toLowerCase()))].sort(),
      };
    });
    const max = latest.reduce<bigint>((best, item) =>
      item.latestBlockNumber > best ? item.latestBlockNumber : best, -1n);
    const atMax = latest.filter(item => item.latestBlockNumber === max);
    const hashes = [...new Set(atMax.flatMap(item => item.latestHashes))].sort();
    const nodesWithHighestObservation = atMax.map(item => item.nodeId).sort();
    return {
      chainId,
      highestObservedBlockNumber: max < 0n ? null : max.toString(),
      onlineNodeCount: online.length,
      nodesWithHighestObservation,
      distinctHighestHashes: hashes,
      converged: online.length > 0 && nodesWithHighestObservation.length === online.length && hashes.length === 1,
    };
  });

  const durationMs = Math.max(0, ...scenario.events.map(event => event.atMs), ...eventLog.map(event => event.atMs));
  return {
    scenarioId: scenario.id,
    description: scenario.description,
    durationMs,
    nodeStates,
    linkStates: [...links.values()].map(link => ({ linkId: link.id, online: link.online })).sort((a, b) => a.linkId.localeCompare(b.linkId)),
    convergence,
    deliveryMetrics: metrics,
    eventLog: eventLog.sort((a, b) => a.atMs - b.atMs || a.eventId.localeCompare(b.eventId)),
    assumptions: [
      "Nodes forward observations over configured directed links with fixed non-negative latency.",
      "A delivery is accepted only if its link and destination node are online at delivery time.",
      "An observation is unique by chain, block number, block hash, and origin node.",
      "The highest observed block is a per-node observation summary, not a canonical chain head.",
    ],
    limitations: [
      "This is a deterministic discrete-event transport model, not an OP Stack consensus or sequencer simulation.",
      "No quorum, canonicality, validity, safety, or finality is inferred from node agreement.",
      "Link latency is fixed; packet loss, bandwidth contention, cryptographic authentication, and real network jitter are not modeled.",
      "Nodes do not automatically replay observations missed during an outage; a later publish event is required.",
    ],
  };
}


/** Stable JSON fixture export; bigint block numbers are encoded as decimal strings. */
export function serializeResilienceNetworkScenario(
  scenario: ResilienceNetworkScenario,
): string {
  return JSON.stringify(scenario, (_key, value) =>
    typeof value === "bigint" ? value.toString() : value,
  );
}

/** Parse and validate a previously exported deterministic scenario fixture. */
export function deserializeResilienceNetworkScenario(
  serialized: string,
): ResilienceNetworkScenario {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error("Scenario fixture must be valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Scenario fixture must be an object");
  }
  const value = parsed as Record<string, unknown>;
  if (typeof value.id !== "string" || typeof value.description !== "string" ||
      !Array.isArray(value.nodes) || !Array.isArray(value.links) ||
      !Array.isArray(value.events)) {
    throw new Error("Scenario fixture is missing required fields");
  }
  const events: NetworkSimulationEvent[] = value.events.map((raw: unknown) => {
    if (typeof raw !== "object" || raw === null) throw new Error("Invalid event fixture");
    const event = raw as Record<string, unknown>;
    if (typeof event.id !== "string" || typeof event.atMs !== "number" ||
        !Number.isFinite(event.atMs) || event.atMs < 0 ||
        typeof event.type !== "string") {
      throw new Error("Invalid event fixture fields");
    }
    if (event.type === "PUBLISH_OBSERVATION") {
      if (typeof event.nodeId !== "string" ||
          typeof event.observation !== "object" || event.observation === null) {
        throw new Error("Invalid observation event fixture");
      }
      const observation = event.observation as Record<string, unknown>;
      if (typeof observation.chainId !== "string" ||
          typeof observation.blockNumber !== "string" ||
          !/^\\d+$/.test(observation.blockNumber) ||
          typeof observation.blockHash !== "string" ||
          !/^0x[0-9a-fA-F]{64}$/.test(observation.blockHash)) {
        throw new Error("Invalid observation fixture fields");
      }
      return {
        id: event.id,
        atMs: event.atMs,
        type: "PUBLISH_OBSERVATION",
        nodeId: event.nodeId,
        observation: {
          chainId: observation.chainId,
          blockNumber: BigInt(observation.blockNumber),
          blockHash: observation.blockHash as `0x${string}`,
        },
      };
    }
    if (event.type === "SET_LINK_STATE" &&
        typeof event.linkId === "string" && typeof event.online === "boolean") {
      return {
        id: event.id,
        atMs: event.atMs,
        type: "SET_LINK_STATE",
        linkId: event.linkId,
        online: event.online,
      };
    }
    if (event.type === "SET_NODE_STATE" &&
        typeof event.nodeId === "string" && typeof event.online === "boolean") {
      return {
        id: event.id,
        atMs: event.atMs,
        type: "SET_NODE_STATE",
        nodeId: event.nodeId,
        online: event.online,
      };
    }
    throw new Error("Unsupported or malformed network event fixture");
  });
  const nodes = value.nodes.map((raw: unknown) => {
    if (typeof raw !== "object" || raw === null) throw new Error("Invalid node fixture");
    const node = raw as Record<string, unknown>;
    if (typeof node.id !== "string" || !Array.isArray(node.chainIds) ||
        !node.chainIds.every((chainId: unknown) => typeof chainId === "string")) {
      throw new Error("Invalid node fixture fields");
    }
    return { id: node.id, chainIds: node.chainIds as string[] };
  });
  const links = value.links.map((raw: unknown) => {
    if (typeof raw !== "object" || raw === null) throw new Error("Invalid link fixture");
    const link = raw as Record<string, unknown>;
    if (typeof link.id !== "string" || typeof link.from !== "string" ||
        typeof link.to !== "string" || typeof link.latencyMs !== "number") {
      throw new Error("Invalid link fixture fields");
    }
    return {
      id: link.id,
      from: link.from,
      to: link.to,
      latencyMs: link.latencyMs,
    };
  });
  return {
    id: value.id,
    description: value.description,
    nodes,
    links,
    events,
  };
}


export const NETWORK_SCENARIO_SCHEMA_VERSION = "1.0.0" as const;

interface SerializedNetworkObservation {
  chainId: string;
  blockNumber: string;
  blockHash: `0x${string}`;
}
type SerializedNetworkEvent =
  | { id: string; atMs: number; type: "PUBLISH_OBSERVATION"; nodeId: string; observation: SerializedNetworkObservation }
  | { id: string; atMs: number; type: "SET_LINK_STATE"; linkId: string; online: boolean }
  | { id: string; atMs: number; type: "SET_NODE_STATE"; nodeId: string; online: boolean };

interface SerializedNetworkScenario {
  id: string;
  description: string;
  nodes: Array<{ id: string; chainIds: string[] }>;
  links: SimulationNetworkLink[];
  events: SerializedNetworkEvent[];
}

interface NetworkScenarioArchive {
  schemaVersion: typeof NETWORK_SCENARIO_SCHEMA_VERSION;
  scenario: SerializedNetworkScenario;
}

/** Serializes a scenario into a stable, versioned, BigInt-safe archive. */
export function serializeResilienceNetworkScenario(
  scenario: ResilienceNetworkScenario,
): string {
  const normalized: SerializedNetworkScenario = {
    id: scenario.id,
    description: scenario.description,
    nodes: [...scenario.nodes]
      .map(node => ({ id: node.id, chainIds: [...node.chainIds].sort() }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    links: [...scenario.links]
      .map(link => ({ ...link }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    events: [...scenario.events]
      .sort((a, b) => a.atMs - b.atMs || a.id.localeCompare(b.id))
      .map(event => event.type === "PUBLISH_OBSERVATION"
        ? {
            ...event,
            observation: {
              ...event.observation,
              blockNumber: event.observation.blockNumber.toString(),
            },
          }
        : { ...event }),
  };
  const archive: NetworkScenarioArchive = {
    schemaVersion: NETWORK_SCENARIO_SCHEMA_VERSION,
    scenario: normalized,
  };
  return JSON.stringify(archive, null, 2);
}

/** Restores and validates a versioned network scenario archive. */
export function deserializeResilienceNetworkScenario(
  serialized: string,
): ResilienceNetworkScenario {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error("Scenario archive must be valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Scenario archive must be an object");
  }
  const archive = parsed as Partial<NetworkScenarioArchive>;
  if (archive.schemaVersion !== NETWORK_SCENARIO_SCHEMA_VERSION ||
      typeof archive.scenario !== "object" || archive.scenario === null) {
    throw new Error("Unsupported or malformed scenario archive");
  }

  const raw = archive.scenario as SerializedNetworkScenario;
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.links) ||
      !Array.isArray(raw.events)) {
    throw new Error("Scenario archive is missing topology or events");
  }
  const events: NetworkSimulationEvent[] = raw.events.map(event => {
    if (event.type !== "PUBLISH_OBSERVATION") return { ...event };
    if (!/^(0|[1-9][0-9]*)$/.test(event.observation.blockNumber)) {
      throw new Error("Archived block number must be a non-negative decimal integer");
    }
    return {
      ...event,
      observation: {
        ...event.observation,
        blockNumber: BigInt(event.observation.blockNumber),
      },
    };
  });
  const scenario: ResilienceNetworkScenario = {
    id: raw.id,
    description: raw.description,
    nodes: raw.nodes.map(node => ({ id: node.id, chainIds: [...node.chainIds] })),
    links: raw.links.map(link => ({ ...link })),
    events,
  };
  runResilienceNetworkSimulation(scenario);
  return scenario;
}
