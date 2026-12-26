import { afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { OutcomeIntelligenceReport } from "../../prediction/outcome-intelligence.js";
import {
  isPublicOutcomeReport,
  PublicOutcomeReadModel,
  type PublicOutcomeReport,
} from "./outcome-report.js";
import { PublicObservatoryReadModel } from "./resilience-passport.js";
import { listenPublicObservatory } from "./http-server.js";

const servers: Server[] = [];
const report: PublicOutcomeReport = {
  reportType: "SIO_OUTCOME_REPORT",
  schemaVersion: "1.0.0",
  report: {
    reportId: "outcome-001",
    generatedAtMs: 1_800_000_000_000,
    horizonMs: 60_000,
    overallSignal: "SINGLE_DETERIORATING_TREND",
    forecasts: [{
      metricKey: "network.offline_nodes",
      unit: "nodes",
      direction: "HIGHER_IS_WORSE",
      trend: "DETERIORATING",
      observedPointCount: 4,
      historyStartMs: 1_799_999_000_000,
      historyEndMs: 1_800_000_000_000,
      forecastAtMs: 1_800_000_060_000,
      forecastValue: 2,
      empiricalResidualLower: 1,
      empiricalResidualUpper: 3,
      slopePerHorizon: 0.5,
      maximumAbsoluteResidual: 1,
      evidenceStatus: "COMPLETE",
      explanation: "Synthetic fixture only.",
      limitations: ["Not a probability or production observation."],
    }],
    assumptions: ["Fixture values are synthetic."],
    limitations: ["No protocol outcome is predicted."],
  },
};

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server =>
    new Promise<void>(resolve => server.close(() => resolve())),
  ));
});

describe("public outcome report read model", () => {
  it("validates the versioned report envelope", () => {
    expect(isPublicOutcomeReport(report)).toBe(true);
    expect(isPublicOutcomeReport({ ...report, schemaVersion: "2.0.0" })).toBe(false);
    expect(isPublicOutcomeReport({ ...report, report: { ...report.report, forecasts: [{}] } })).toBe(false);
  });

  it("filters and orders reports deterministically and returns defensive copies", () => {
    const model = new PublicOutcomeReadModel([report]);
    const result = model.listReports({ metricKey: "network.offline_nodes", limit: 10 });
    expect(result.total).toBe(1);
    expect(result.items[0]?.report.reportId).toBe("outcome-001");
    result.items[0]!.report.forecasts[0]!.metricKey = "mutated";
    expect(model.getReport("outcome-001")?.report.forecasts[0]?.metricKey)
      .toBe("network.offline_nodes");
    expect(model.listReports({ metricKey: "missing" }).total).toBe(0);
  });

  it("rejects duplicate IDs, invalid pagination, and invalid reports", () => {
    expect(() => new PublicOutcomeReadModel([report, report])).toThrow("unique");
    expect(() => new PublicOutcomeReadModel([{ ...report, schemaVersion: "2.0.0" } as unknown as PublicOutcomeReport]))
      .toThrow("Invalid public outcome report");
    const model = new PublicOutcomeReadModel([report]);
    expect(() => model.listReports({ limit: 101 })).toThrow("between 1 and 100");
    expect(() => model.listReports({ offset: -1 })).toThrow("non-negative");
  });

  it("serves read-only outcome report list and detail routes", async () => {
    const passports = new PublicObservatoryReadModel([]);
    const outcomes = new PublicOutcomeReadModel([report]);
    const { server, address } = await listenPublicObservatory(passports, 0, "127.0.0.1", outcomes);
    servers.push(server);
    const base = `http://127.0.0.1:${address.port}`;

    const list = await fetch(base + "/api/v1/outcome-reports?metricKey=network.offline_nodes");
    expect(list.status).toBe(200);
    expect((await list.json() as { total: number }).total).toBe(1);

    const detail = await fetch(base + "/api/v1/outcome-reports/outcome-001");
    expect(detail.status).toBe(200);
    expect((await detail.json() as PublicOutcomeReport).report.reportId).toBe("outcome-001");

    expect((await fetch(base + "/api/v1/outcome-reports/missing")).status).toBe(404);
    expect((await fetch(base + "/api/v1/outcome-reports?limit=101")).status).toBe(400);
    expect((await fetch(base + "/api/v1/outcome-reports", { method: "POST" })).status).toBe(405);
  });

  it("returns 503 when no public outcome dataset is configured", async () => {
    const { server, address } = await listenPublicObservatory(new PublicObservatoryReadModel([]));
    servers.push(server);
    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/outcome-reports`);
    expect(response.status).toBe(503);
  });
});
