# Production Deployment & Operations

This repository includes a production container and a hardened Compose example.
It does not deploy itself to a public cloud account; the hosting operator must
choose and configure the target environment.

## Local container

Requirements: Docker Engine with Compose v2.

```sh
docker compose build
docker compose up -d
docker compose ps
```

The Compose example binds the service to `127.0.0.1:3000` and assumes a
reverse proxy or private ingress will provide TLS and any required access
controls. Do not expose the container directly to the public internet without
a security and privacy review.

## Runtime configuration

| Variable | Default | Purpose |
|---|---|---|
| `HOST` | `127.0.0.1` | Bind address; container sets `0.0.0.0` internally. |
| `PORT` | `3000` | HTTP listener port. |
| `SIO_PASSPORTS_FILE` | `public/passports.json` | Read-only JSON array of v1.0.0 Resilience Passports. |
| `SIO_OUTCOME_REPORTS_FILE` | unset | Optional read-only JSON array of v1.0.0 public Outcome Reports. |

The passport file is validated at startup. Invalid JSON, unsupported schema
versions, duplicate passport IDs, or malformed records cause startup to fail
closed. Mount the data file read-only and use a controlled release process to
publish updates.

## Health and readiness

- `GET /healthz`: process health.
- `GET /readyz`: readiness, loaded passport count, and loaded outcome-report count.
- `GET /api/v1/resilience-passports`: paginated public passport collection.
- `GET /api/v1/resilience-passports/{passportId}`: one passport.
- `GET /api/v1/outcome-reports`: paginated public outcome reports.
- `GET /api/v1/outcome-reports/{reportId}`: one public outcome report.

## Operational checklist

1. Build from a reviewed commit and retain the image digest.
2. Run the container smoke workflow and inspect health/readiness.
3. Put the service behind TLS termination and a managed reverse proxy.
4. Configure ingress rate limits, request-size limits, and access logging.
5. Keep passport and outcome-report data read-only; never mount secrets into the public data path.
6. Monitor process restarts, health/readiness, request rates, latency, and 4xx/5xx.
7. Back up the published passport dataset and retain release provenance.
8. Roll back by redeploying the previous reviewed image and dataset version.

## Public launch boundary

A live public deployment requires an explicit hosting target, domain/TLS,
operational owner, retention policy, rate limits, and a completed security and
privacy review. None is inferred or configured by this repository.
