# Security & Privacy Review

## Security posture implemented

- Read-only HTTP API; no transaction signing, submission, sequencer control, or
  write RPC methods.
- Node HTTP server runs as the non-root `node` user in the production image.
- Container filesystem is read-only; Compose drops Linux capabilities and
  enables `no-new-privileges`.
- API responses use `nosniff`, `DENY` framing, no-referrer, and restrictive
  permissions headers.
- Observatory HTML uses a same-origin Content Security Policy with no
  `unsafe-inline` scripts or styles.
- Browser UI renders provider and passport values with `textContent`.
- Endpoint query strings/fragments are omitted from evidence provenance;
  embedded URL credentials are rejected.
- Startup validates passport and optional Outcome Report dataset structures and fails closed on invalid data.
- Evidence bundles preserve provenance and uncertainty; they do not upgrade
  missing or conflicting evidence.

## Data handling

Public passports and Outcome Reports may contain chain IDs, block references, metric histories, scenario descriptions, observation provenance, and evidence findings. Before publishing
a dataset, the operator must confirm that it contains no API keys, credentials,
private keys, personal data, internal hostnames, or confidential incident
details.

Never put secrets in:
- Passport IDs or scenario descriptions.
- Adapter IDs or source IDs.
- Endpoint query parameters or fragments.
- Evidence limitations, assumptions, or free-text findings.

## Operational controls required before public launch

- TLS and HSTS at the reverse proxy.
- Ingress rate limiting and request-size limits.
- DDoS protection and abuse monitoring appropriate to the hosting provider.
- Controlled dataset publication, review, rollback, and retention.
- Dependency/image vulnerability scanning and patch cadence.
- Log retention and privacy review.
- Named operational owner and incident-response contact.

## Explicit non-claims

SIO is not a consensus client, bridge, protocol verifier, or source of
canonicality/finality. Provider agreement is not proof of provider
independence. Conditional projections and synthetic simulations are not
probabilistic guarantees.

## Review status

This is an engineering security baseline and checklist, not an independent
penetration test or legal/privacy certification. A named operator must
complete and record the deployment-specific review before public launch.
