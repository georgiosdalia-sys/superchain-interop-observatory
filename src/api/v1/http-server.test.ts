import { afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";

import type { BlockNode } from "../../domain/types.js";
import { DependencyGraph } from "../../graph/dependency-graph.js";
import { analyzeDependencyRiskPreflight } from "../../risk/dependency-risk-preflight.js";
import { projectRecoveryScenario } from "../../recovery/prediction-recovery.js";
import {
  createResiliencePassport,
  PublicObservatoryReadModel,
} from "./resilience-passport.js";
import { listenPublicObservatory } from "./http-server.js";

const servers: Server[] = [];
function hash(value: number): `0x${string}` {
  return `0x${value.toString(16).padStart(64, "0")}`;
}
function makeReadModel(): PublicObservatoryReadModel {
  const graph = new DependencyGraph();
  const source: BlockNode = {
    chainId: "10",
    blockNumber: 100n,
    blockHash: hash(1),
    parentHash: hash(0),
    timestamp: 100,
  };
  graph.addBlock(source);
  const preflight = analyzeDependencyRiskPreflight(graph, {
    id: "http-fixture",
    description: "HTTP integration fixture",
    hypotheticalReorgedBlocks: [source],
  });
  const projection = projectRecoveryScenario(preflight);
  const item = createResiliencePassport({
    passportId: "passport-http",
    issuedAt: "2026-12-26T12:00:00.000Z",
    preflight,
    projection,
  });
  return new PublicObservatoryReadModel([item]);
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server =>
    new Promise<void>(resolve => server.close(() => resolve())),
  ));
});

describe("public observatory HTTP API", () => {
  it("serves the public Observatory dashboard at the root path", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const response = await fetch(`http://127.0.0.1:${address.port}/`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("content-security-policy")).toContain("object-src");
    const html = await response.text();
    expect(html).toContain("Superchain Interop Observatory");
    expect(html).toContain("Outcome Intelligence");
  });

  it("serves health, passport list, filtered list, and passport detail", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const base = `http://127.0.0.1:${address.port}`;

    const health = await fetch(base + "/healthz");
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: "ok", apiVersion: "v1" });

    const list = await fetch(base + "/api/v1/resilience-passports");
    expect(list.status).toBe(200);
    const body = await list.json() as { total: number; items: Array<{ passportId: string }> };
    expect(body.total).toBe(1);
    expect(body.items[0]?.passportId).toBe("passport-http");

    const filtered = await fetch(base + "/api/v1/resilience-passports?chainId=10&limit=1");
    expect(filtered.status).toBe(200);
    expect((await filtered.json() as { total: number }).total).toBe(1);

    const detail = await fetch(base + "/api/v1/resilience-passports/passport-http");
    expect(detail.status).toBe(200);
    expect((await detail.json() as { passportId: string }).passportId).toBe("passport-http");
  });

  it("returns stable client errors for missing records, invalid query, and write methods", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const base = `http://127.0.0.1:${address.port}`;

    expect((await fetch(base + "/api/v1/resilience-passports/missing")).status).toBe(404);
    expect((await fetch(base + "/api/v1/resilience-passports?limit=abc")).status).toBe(400);
    expect((await fetch(base + "/api/v1/resilience-passports?limit=101")).status).toBe(400);
    expect((await fetch(base + "/api/v1/resilience-passports", { method: "POST" })).status).toBe(405);
  });

  it("returns 404 for unknown paths and applies no-store response policy", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const response = await fetch(`http://127.0.0.1:${address.port}/unknown`);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});


  it("serves external assets with a strict content security policy", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const base = `http://127.0.0.1:${address.port}`;

    const page = await fetch(base + "/");
    const csp = page.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("unsafe-inline");

    const script = await fetch(base + "/app.js");
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toContain("javascript");
    const scriptText = await script.text();
    expect(scriptText).toContain("textContent");
    expect(scriptText).toContain("/api/v1/outcome-reports");

    const styles = await fetch(base + "/styles.css");
    expect(styles.status).toBe(200);
    expect(styles.headers.get("content-type")).toContain("text/css");
  });

  it("returns 400 for malformed encoded passport IDs", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/v1/resilience-passports/%E0%A4%A`,
    );
    expect(response.status).toBe(400);
  });


  it("exposes health and readiness endpoints with hardened response headers", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const base = `http://127.0.0.1:${address.port}`;

    const health = await fetch(base + "/healthz");
    expect(health.status).toBe(200);
    expect(health.headers.get("x-frame-options")).toBe("DENY");
    expect(health.headers.get("referrer-policy")).toBe("no-referrer");
    expect(health.headers.get("permissions-policy")).toContain("camera=()");

    const ready = await fetch(base + "/readyz");
    expect(ready.status).toBe(200);
    expect(await ready.json()).toMatchObject({
      status: "ready",
      apiVersion: "v1",
      outcomeReportCount: 0,
    });
  });

  it("supports HEAD without returning a response body", async () => {
    const { server, address } = await listenPublicObservatory(makeReadModel());
    servers.push(server);
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/v1/resilience-passports`,
      { method: "HEAD" },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });
