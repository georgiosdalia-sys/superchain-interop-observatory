# Public Observatory and Developer API v1

M8 supplies a read-only HTTP API, a browser dashboard, and a versioned
Resilience Passport read model.

## Start locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run start:api
```

The default server binds to `127.0.0.1:3000` and loads
`public/passports.json`. The checked-in default dataset is intentionally
empty. To serve a reviewed passport dataset, set `SIO_PASSPORTS_FILE` to a
JSON file containing an array of v1.0.0 Resilience Passport objects.

Optional environment variables:
- `HOST`: bind address (default `127.0.0.1`; configure a trusted reverse
  proxy before exposing the service externally).
- `PORT`: TCP port (default `3000`).
- `SIO_PASSPORTS_FILE`: local JSON dataset path (default
  `public/passports.json`).

## Browser Observatory

Open `http://127.0.0.1:3000/`. The dashboard fetches the published passport
collection, supports chain-ID filtering, and exposes evidence references,
assumptions, and limitations. It uses text-only DOM rendering for API values
and does not execute content from passport records.

## API routes

- `GET /healthz`: process health.
- `GET /api/v1/resilience-passports?chainId=10&limit=50&offset=0`: list,
  optionally filter by chain and paginate.
- `GET /api/v1/resilience-passports/{passportId}`: retrieve one passport.

Only GET and HEAD are accepted. Writes return HTTP 405. Unknown records and
routes return 404. Invalid query parameters return 400. Responses use
`Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

The machine-readable contract is in `docs/openapi-v1.yaml`.

## Publication and security boundary

The server is a read-only reference implementation. The dataset is loaded
from a local file at process startup; it does not ingest live RPC data,
authenticate publishers, persist edits, or provide a hosted production
deployment. Bind to localhost by default. Before public deployment, add
operator authentication for data publication, TLS/reverse-proxy controls,
rate limiting, monitoring, privacy review, and a verified production data
pipeline. Never include private keys, credentials, or personal data in a
passport dataset.

Passport assessments are evidence-bounded analytical labels, not protocol
safety, canonicality, validity, or finality guarantees. No exposure observed
must not be interpreted as safe.
