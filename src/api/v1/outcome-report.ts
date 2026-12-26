import type { OutcomeIntelligenceReport } from "../../prediction/outcome-intelligence.js";

export const PUBLIC_OUTCOME_REPORT_SCHEMA_VERSION = "1.0.0" as const;

export interface PublicOutcomeReport {
  reportType: "SIO_OUTCOME_REPORT";
  schemaVersion: typeof PUBLIC_OUTCOME_REPORT_SCHEMA_VERSION;
  report: OutcomeIntelligenceReport;
}

export interface OutcomeReportListQuery {
  metricKey?: string;
  limit?: number;
  offset?: number;
}

export interface OutcomeReportListResult {
  apiVersion: "v1";
  schemaVersion: typeof PUBLIC_OUTCOME_REPORT_SCHEMA_VERSION;
  total: number;
  limit: number;
  offset: number;
  items: PublicOutcomeReport[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Runtime boundary for untrusted public outcome datasets. */
export function isPublicOutcomeReport(value: unknown): value is PublicOutcomeReport {
  if (!isRecord(value) || value.reportType !== "SIO_OUTCOME_REPORT" ||
      value.schemaVersion !== PUBLIC_OUTCOME_REPORT_SCHEMA_VERSION ||
      !isRecord(value.report)) return false;
  const report = value.report;
  if (typeof report.reportId !== "string" || !report.reportId.trim() ||
      typeof report.generatedAtMs !== "number" || !Number.isFinite(report.generatedAtMs) ||
      typeof report.horizonMs !== "number" || !Number.isFinite(report.horizonMs) ||
      report.horizonMs <= 0 ||
      !["SINGLE_DETERIORATING_TREND", "MULTIPLE_DETERIORATING_TRENDS",
        "NO_DETERIORATING_TREND", "INSUFFICIENT_EVIDENCE"].includes(String(report.overallSignal)) ||
      !Array.isArray(report.forecasts) || !Array.isArray(report.assumptions) ||
      !Array.isArray(report.limitations) ||
      !report.assumptions.every(item => typeof item === "string") ||
      !report.limitations.every(item => typeof item === "string")) return false;

  return report.forecasts.every(raw => {
    if (!isRecord(raw)) return false;
    return typeof raw.metricKey === "string" && raw.metricKey.trim().length > 0 &&
      typeof raw.unit === "string" &&
      ["HIGHER_IS_WORSE", "LOWER_IS_WORSE", "NEUTRAL"].includes(String(raw.direction)) &&
      ["DETERIORATING", "IMPROVING", "STABLE", "TREND_UPWARD",
        "TREND_DOWNWARD", "INDETERMINATE"].includes(String(raw.trend)) &&
      Number.isInteger(raw.observedPointCount) && (raw.observedPointCount as number) >= 0 &&
      ["COMPLETE", "INCOMPLETE", "CONFLICTING"].includes(String(raw.evidenceStatus)) &&
      typeof raw.explanation === "string" && Array.isArray(raw.limitations) &&
      raw.limitations.every(item => typeof item === "string") &&
      ["forecastAtMs", "forecastValue", "empiricalResidualLower",
        "empiricalResidualUpper", "slopePerHorizon", "maximumAbsoluteResidual",
        "historyStartMs", "historyEndMs"].every(key =>
          raw[key] === null || (typeof raw[key] === "number" && Number.isFinite(raw[key])),
        );
  });
}

/** Immutable, deterministic read model for public, versioned outcome reports. */
export class PublicOutcomeReadModel {
  private readonly reports: readonly PublicOutcomeReport[];

  constructor(reports: readonly PublicOutcomeReport[]) {
    const ids = reports.map(item => item.report.reportId);
    if (new Set(ids).size !== ids.length) throw new Error("Outcome report IDs must be unique");
    if (!reports.every(isPublicOutcomeReport)) throw new Error("Invalid public outcome report");
    this.reports = reports.map(item => structuredClone(item));
  }

  getReport(reportId: string): PublicOutcomeReport | undefined {
    const item = this.reports.find(report => report.report.reportId === reportId);
    return item ? structuredClone(item) : undefined;
  }

  listReports(query: OutcomeReportListQuery = {}): OutcomeReportListResult {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new Error("limit must be an integer between 1 and 100");
    }
    if (!Number.isInteger(offset) || offset < 0) {
      throw new Error("offset must be a non-negative integer");
    }
    const filtered = this.reports
      .filter(item => !query.metricKey ||
        item.report.forecasts.some(forecast => forecast.metricKey === query.metricKey))
      .sort((a, b) =>
        b.report.generatedAtMs - a.report.generatedAtMs ||
        a.report.reportId.localeCompare(b.report.reportId),
      );
    return {
      apiVersion: "v1",
      schemaVersion: PUBLIC_OUTCOME_REPORT_SCHEMA_VERSION,
      total: filtered.length,
      limit,
      offset,
      items: filtered.slice(offset, offset + limit).map(item => structuredClone(item)),
    };
  }
}
