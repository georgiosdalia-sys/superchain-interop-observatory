# Native Interop Message Evidence Collection

## Status

Design baseline for the read-only native OP Stack message-observation pipeline.
This document does not claim that any configured chain currently participates in
the same native Interop dependency set, and it does not create message records.

## Protocol facts used by the collector

The collector follows the OP Stack Interop messaging specification:

- An initiating message is a source-chain log. Its identifier consists of
  `origin`, `blockNumber`, `logIndex`, `timestamp`, and `chainId`.
- The message payload is the concatenation of the log topics (32 bytes each)
  followed by the log data.
- An executing message is represented by an `ExecutingMessage(bytes32, Identifier)`
  log emitted by the `CrossL2Inbox` predeploy at
  `0x4200000000000000000000000000000000000022`.
- The event's indexed `msgHash` is the keccak256 hash of the initiating
  message payload; the non-indexed event data ABI-encodes the Identifier.
- A match requires the source log to match the complete Identifier and the
  payload hash. Matching only a transaction hash, address, block height, or
  message hash is insufficient.

## Collection and matching procedure

1. Read the operator-configured chain and RPC endpoint set. Never accept
   arbitrary RPC URLs from a public API request.
2. On each configured destination chain, query bounded log ranges for the
   CrossL2Inbox predeploy and the exact ExecutingMessage event signature.
3. Decode the event's Identifier and indexed message hash with strict ABI
   length, topic-count, integer-range, and address validation.
4. Resolve the Identifier against the configured source chain using
   `eth_getLogs` at the identified block height, then select the exact
   `origin` and `logIndex` and verify the source block timestamp.
5. Serialize the source log payload exactly as specified and compute
   keccak256. Compare it with the event's indexed `msgHash`.
6. Preserve both sides' raw log references, endpoint provenance, block
   references, observation times, and any missing/conflicting evidence.
7. Emit a confirmed dependency edge only after every required comparison
   succeeds. Missing, conflicting, or unavailable evidence remains explicitly
   incomplete; it must never be silently promoted to confirmed.
8. Apply the protocol's seven-day expiry rule as a separately reported
   observation, not as a claim about canonicality or finality.

## Required evidence states

- `CONFIRMED`: exact Identifier, source log, timestamp, and payload hash match.
- `INCOMPLETE`: source data or one or more independent observations are absent.
- `CONFLICTING`: available observations disagree on a required field.
- `UNKNOWN`: the evidence is insufficient to classify the relationship.

Endpoint agreement is provider-observation evidence only. It does not prove
provider independence, canonicality, validity, safety, or finality.

## Safety and scope boundaries

- Read-only JSON-RPC only: `eth_chainId`, `eth_getBlockByNumber`, and
  bounded `eth_getLogs`.
- No transaction submission, signing, wallet access, sequencer control, or
  protocol intervention.
- Do not infer native Interop membership from chain names or RPC reachability.
  Chain dependency-set configuration must be explicit and versioned.
- Do not create Resilience Passports from block observations alone. Passport
  creation requires a complete graph snapshot with verified message edges and
  an explicit, documented hypothetical scenario.
- Every public result must retain its evidence references, assumptions, and
  limitations.

## Implementation gates

- [ ] Add strict ExecutingMessage event decoding and unit tests.
- [ ] Add a bounded, read-only log query interface and tests.
- [ ] Add exact Identifier-to-source-log matching and payload keccak256 tests.
- [ ] Add multi-endpoint provenance and incomplete/conflicting classifications.
- [ ] Add API contract, limits, and abuse-resistance tests.
- [ ] Verify against official OP Stack specification fixtures or independently
      reproducible live observations before publishing any message evidence.
