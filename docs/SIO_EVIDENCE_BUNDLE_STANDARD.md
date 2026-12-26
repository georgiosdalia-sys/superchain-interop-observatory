# SIO Evidence Bundle Standard v1.0.0

The SIO Evidence Bundle is a versioned JSON interchange envelope for observed
block and cross-chain dependency evidence.

## Contract

- Type: `SIO_EVIDENCE_BUNDLE`
- Schema version: `1.0.0`
- JSON Schema: `schemas/sio-evidence-bundle-v1.schema.json`
- Internal block numbers are BigInt; the interchange format encodes them as
  non-negative decimal strings.
- Every bundle identifies its adapter, adapter version, source, collection
  time, and creation time.
- Blocks, dependency edges, and endpoint observations are deterministically
  ordered by chain/block identity, message log index, requested block, and
  endpoint ID.
- Evidence status is preserved as CONFIRMED, INCOMPLETE, CONFLICTING, or
  UNKNOWN. Unknown evidence is never upgraded during import.

## Export and import

Use `createEvidenceBundle` to build a bundle from a graph snapshot.
`serializeEvidenceBundle` validates before producing JSON.
`deserializeEvidenceBundle` rejects malformed JSON, unsupported versions,
and invalid nested data.

## Compatibility

The v1 envelope is additive only through a new schema version. Consumers
should reject unknown schema versions rather than guessing field semantics.
The bundle carries observations and derived graph evidence; it does not
establish canonicality, validity, safety, or finality.

## Provenance and privacy

Source endpoint identifiers may be included when appropriate, but credentials,
API keys, private keys, signed transactions, and secrets must never be placed
in a bundle. Consumers remain responsible for their own retention and privacy
policies.


## Endpoint observations

Each requested block observation is preserved independently per endpoint:
`OBSERVED`, `MISSING_BLOCK`, or `ERROR`. Errors retain a stable error code
without copying arbitrary provider error text. Observed block numbers and
message block numbers remain decimal strings in the interchange format.

The read-only `RpcObservationEvidenceAdapter` provides a reference integration
for HTTP(S) JSON-RPC endpoints and collects bounded block ranges. It retains
endpoint disagreement rather than selecting a majority or canonical endpoint.
