# External Evidence Adapter SDK

External sources can integrate by implementing `EvidenceSourceAdapter` and
registering it with `EvidenceAdapterRegistry`.

## Contract

An adapter declares:
- A stable adapter ID and version.
- Read-only capabilities such as READ_BLOCKS, READ_DEPENDENCIES,
  READ_RPC_OBSERVATIONS, or IMPORT_EVIDENCE_BUNDLE.
- An asynchronous `collect` method that returns a validated SIO Evidence
  Bundle.

The capability union deliberately contains no write, signing, or transaction
submission operations. The registry validates request ranges, bundle schema,
and adapter provenance before returning a collection result.

## Example

```ts
const registry = new EvidenceAdapterRegistry();
registry.register(myExternalReadOnlyAdapter);

const result = await registry.collect("my-adapter", {
  requestId: "support-case-123",
  chainIds: ["10", "20"],
  fromBlock: "100000",
  toBlock: "101000",
});
```

The example is an adapter contract, not a claim that a third-party provider is
already integrated. External implementers are responsible for provider
authentication, rate limits, retries, endpoint trust, and data licensing.
Secrets must remain in the adapter's own secure configuration and must never
be serialized into an evidence bundle.

## Current integration status

The repository provides the v1 standard, validation, serialization, and
adapter registry. Provider-specific production adapters and independent
compatibility certifications are future work.
