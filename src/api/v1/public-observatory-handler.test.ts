import { describe, expect, it } from "vitest";

import {
  PublicObservatoryReadModel,
  type ResiliencePassport,
} from "./resilience-passport.js";
import { createPublicObservatoryHandler } from "./public-observatory-handler.js";

const passport: ResiliencePassport = {
  passportType: "SIO_RESILIENCE_PASSPORT",
  schemaVersion: "1.0.0",
  passportId: "public-001",
  issuedAt: "2026-12-26T12:00:00.000Z",
  subject: { chainIds: ["10"], blocks: [] },
  scenario: {
    id: "scenario-001",
    description: "Public fixture",
    hypotheticalReorgedBlocks: [],
  },
  assessment: "NO_EXPOSURE_OBSERVED",
  evidenceCompleteness: "COMPLETE",
  dependencyExposure: {
    impactedBlockCount: 0,
    confirmedDependencyCount: 0,
    uncertainDependencyCount: 0,
    findingCount: 0,
  },
  conditionalProjection: {
    status: "NO_EXPOSURE_OBSERVED",
    statement: "No confirmed exposure observed in supplied graph.",
    guidance: ["RETAIN_BASELINE_EVIDENCE"],
  },
  evidenceReferences: [],
  assumptions: [],
  limitations: ["Not a SAFE or finality assertion."],
};

describe("public observatory HTTP adapter", () => {
  const handler = createPublicObservatoryHandler(
    new PublicObservatoryReadModel([passport]),
  );

  it("serves the versioned passport collection and supports filters", async () => {
    const response = await handler(new Request(
      "https://api.example.test/api/v1/resilience-passports?chainId=10&limit=10",
    ));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = await response.json() as { apiVersion: string; total: number };
    expect(body.apiVersion).toBe("v1");
    expect(body.total).toBe(1);
  });

  it("serves a single passport and returns 404 for an unknown ID", async () => {
    const found = await handler(new Request(
      "https://api.example.test/api/v1/resilience-passports/public-001",
    ));
    expect(found.status).toBe(200);
    expect((await found.json() as ResiliencePassport).passportId).toBe("public-001");

    const missing = await handler(new Request(
      "https://api.example.test/api/v1/resilience-passports/missing",
    ));
    expect(missing.status).toBe(404);
  });

  it("rejects non-GET requests and unknown routes", async () => {
    const post = await handler(new Request(
      "https://api.example.test/api/v1/resilience-passports",
      { method: "POST" },
    ));
    expect(post.status).toBe(405);

    const unknown = await handler(new Request("https://api.example.test/other"));
    expect(unknown.status).toBe(404);
  });

  it("returns 400 for invalid pagination", async () => {
    const response = await handler(new Request(
      "https://api.example.test/api/v1/resilience-passports?limit=1000",
    ));
    expect(response.status).toBe(400);
    expect((await response.json() as { error: string }).error).toBe("INVALID_QUERY");
  });
});
