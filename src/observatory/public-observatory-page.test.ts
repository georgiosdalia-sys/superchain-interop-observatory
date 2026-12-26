import { describe, expect, it } from "vitest";

import type { ResiliencePassport } from "../api/v1/resilience-passport.js";
import { renderPublicObservatoryPage } from "./public-observatory-page.js";

const passport: ResiliencePassport = {
  passportType: "SIO_RESILIENCE_PASSPORT",
  schemaVersion: "1.0.0",
  passportId: "id<script>alert(1)</script>",
  issuedAt: "2026-12-26T12:00:00.000Z",
  subject: { chainIds: ["10"], blocks: [] },
  scenario: {
    id: "scenario",
    description: "<img src=x onerror=alert(1)>",
    hypotheticalReorgedBlocks: [],
  },
  assessment: "INCOMPLETE",
  evidenceCompleteness: "INCOMPLETE",
  dependencyExposure: {
    impactedBlockCount: 0,
    confirmedDependencyCount: 0,
    uncertainDependencyCount: 0,
    findingCount: 0,
  },
  conditionalProjection: {
    status: "UNRESOLVED",
    statement: "Evidence incomplete",
    guidance: ["RECOLLECT_MISSING_EVIDENCE"],
  },
  evidenceReferences: [],
  assumptions: [],
  limitations: ["No safety or finality assertion."],
};

describe("public Observatory page", () => {
  it("renders a static accessible summary and passport links", () => {
    const html = renderPublicObservatoryPage([passport]);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("Superchain Interop Observatory");
    expect(html).toContain("Incomplete evidence: 1");
    expect(html).toContain("/api/v1/resilience-passports/id%3Cscript%3Ealert(1)%3C%2Fscript%3E");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>alert(1)</script>");
  });

  it("renders an empty state and does not add numeric reliability scores", () => {
    const html = renderPublicObservatoryPage([]);
    expect(html).toContain("No passports have been published.");
    expect(html).toContain("No numeric reliability score is provided.");
    expect(html).not.toContain("score:</");
  });
});
