import { describe, expect, it } from "vitest";

import { runResilienceNetworkSimulation } from "../simulation/network/resilience-network.js";
import {
  backtestOutcomeForecast,
  buildOutcomeMetricSeries,
  detectOutcomeDrift,
  evaluateForecastErrorBounds,
  generateOutcomeIntelligence,
  networkReportToOutcomeSnapshot,
  type OutcomeMetricSeries,
  type NetworkOutcomeSnapshot,
} from "./outcome-intelligence.js";

const hash = "0x" + "a".repeat(64) as `0x${string}`;

function networkReport() {
  return runResilienceNetworkSimulation({
    id: "forecast-fixture",
    description: "Single-node network observation",
    nodes: [{ id: "node-a", chainIds: ["10"] }],
    links: [],
    events: [{
      id: "publish",
      atMs: 0,
      type: "PUBLISH_OBSERVATION",
      nodeId: "node-a",
      observation: { chainId: "10", blockNumber: 1n, blockHash: hash },
    }],
  });
}
function snapshot(id: string, time: number, dropped: number): NetworkOutcomeSnapshot {
  const report = networkReport();
  const base = networkReportToOutcomeSnapshot(report, id, time);
  return {
    ...base,
    metrics: base.metrics.map(metric => metric.key === "network.dropped_deliveries"
      ? { ...metric, value: dropped }
      : metric),
  };
}
function series(key: string, values: number[], direction: OutcomeMetricSeries["direction"] = "HIGHER_IS_WORSE"): OutcomeMetricSeries {
  return {
    key,
    unit: "events",
    direction,
    points: values.map((value, index) => ({
      timestampMs: index * 1000,
      value,
      evidenceStatus: "COMPLETE" as const,
      sourceId: "source-" + index,
    })),
  };
}

describe("predictive outcome intelligence", () => {
  it("derives timestamped metrics from M9 network simulation reports", () => {
    const report = networkReport();
    const result = networkReportToOutcomeSnapshot(report, "snapshot-1", 12345);
    expect(result.measuredAtMs).toBe(12345);
    expect(result.metrics.find(item => item.key === "network.dropped_deliveries")?.value).toBe(0);
    expect(result.metrics.find(item => item.key === "network.offline_nodes")?.value).toBe(0);
  });

  it("builds deterministic metric series from network snapshots", () => {
    const result = buildOutcomeMetricSeries([
      snapshot("s3", 3000, 3),
      snapshot("s1", 1000, 1),
      snapshot("s2", 2000, 2),
    ]);
    const dropped = result.find(item => item.key === "network.dropped_deliveries");
    expect(dropped?.points.map(point => point.value)).toEqual([1, 2, 3]);
    expect(dropped?.points.map(point => point.timestampMs)).toEqual([1000, 2000, 3000]);
  });

  it("forecasts a deteriorating trend with an empirical residual envelope", () => {
    const report = generateOutcomeIntelligence({
      reportId: "trend-up",
      generatedAtMs: 4000,
      horizonMs: 1000,
      series: [series("network.dropped_deliveries", [1, 2, 3, 4])],
    });
    expect(report.overallSignal).toBe("SINGLE_DETERIORATING_TREND");
    expect(report.forecasts[0]?.trend).toBe("DETERIORATING");
    expect(report.forecasts[0]?.forecastValue).toBeCloseTo(5, 6);
    expect(report.forecasts[0]?.empiricalResidualLower).toBeDefined();
    expect(report.forecasts[0]?.empiricalResidualUpper).toBeDefined();
  });

  it("identifies an improving trend and does not assign adverse meaning to neutral metrics", () => {
    const report = generateOutcomeIntelligence({
      reportId: "trend-down",
      generatedAtMs: 4000,
      horizonMs: 1000,
      series: [
        series("network.dropped_deliveries", [4, 3, 2, 1]),
        series("network.successful_deliveries", [1, 2, 3, 4], "NEUTRAL"),
      ],
    });
    expect(report.overallSignal).toBe("NO_DETERIORATING_TREND");
    expect(report.forecasts.find(item => item.metricKey === "network.dropped_deliveries")?.trend).toBe("IMPROVING");
    expect(report.forecasts.find(item => item.metricKey === "network.successful_deliveries")?.trend).toBe("TREND_UPWARD");
  });

  it("does not forecast from fewer than three observations", () => {
    const report = generateOutcomeIntelligence({
      reportId: "too-short",
      generatedAtMs: 2000,
      horizonMs: 1000,
      series: [series("short", [1, 2])],
    });
    expect(report.overallSignal).toBe("INSUFFICIENT_EVIDENCE");
    expect(report.forecasts[0]?.evidenceStatus).toBe("INCOMPLETE");
    expect(report.forecasts[0]?.forecastValue).toBeNull();
  });

  it("does not forecast from incomplete or conflicting evidence", () => {
    const incomplete: OutcomeMetricSeries = {
      ...series("incomplete", [1, 2, 3]),
      points: series("incomplete", [1, 2, 3]).points.map((point, index) => ({
        ...point,
        evidenceStatus: index === 1 ? "INCOMPLETE" as const : "COMPLETE" as const,
      })),
    };
    const conflicting: OutcomeMetricSeries = {
      ...series("conflicting", [1, 2, 3]),
      points: series("conflicting", [1, 2, 3]).points.map((point, index) => ({
        ...point,
        evidenceStatus: index === 2 ? "CONFLICTING" as const : "COMPLETE" as const,
      })),
    };
    const report = generateOutcomeIntelligence({
      reportId: "bad-evidence",
      generatedAtMs: 4000,
      horizonMs: 1000,
      series: [incomplete, conflicting],
    });
    expect(report.overallSignal).toBe("INSUFFICIENT_EVIDENCE");
    expect(report.forecasts.find(item => item.metricKey === "incomplete")?.evidenceStatus).toBe("INCOMPLETE");
    expect(report.forecasts.find(item => item.metricKey === "conflicting")?.evidenceStatus).toBe("CONFLICTING");
  });

  it("rejects duplicate timestamps, duplicate metric keys, and invalid horizons", () => {
    const duplicateTime: OutcomeMetricSeries = {
      ...series("duplicate", [1, 2, 3]),
      points: [
        { timestampMs: 0, value: 1, evidenceStatus: "COMPLETE", sourceId: "a" },
        { timestampMs: 0, value: 2, evidenceStatus: "COMPLETE", sourceId: "b" },
        { timestampMs: 2, value: 3, evidenceStatus: "COMPLETE", sourceId: "c" },
      ],
    };
    const report = generateOutcomeIntelligence({
      reportId: "duplicate-time",
      generatedAtMs: 3000,
      horizonMs: 1000,
      series: [duplicateTime],
    });
    expect(report.forecasts[0]?.evidenceStatus).toBe("INCOMPLETE");
    expect(() => generateOutcomeIntelligence({
      reportId: "bad-horizon",
      generatedAtMs: 1,
      horizonMs: 0,
      series: [],
    })).toThrow("positive");
    expect(() => generateOutcomeIntelligence({
      reportId: "duplicate-key",
      generatedAtMs: 1,
      horizonMs: 1,
      series: [series("same", [1, 2, 3]), series("same", [1, 2, 3])],
    })).toThrow("unique");
  });

  it("produces multiple-trend summary without probability or risk scores", () => {
    const report = generateOutcomeIntelligence({
      reportId: "multiple",
      generatedAtMs: 4000,
      horizonMs: 1000,
      series: [
        series("dropped", [1, 2, 3]),
        series("offline", [0, 1, 2]),
      ],
    });
    expect(report.overallSignal).toBe("MULTIPLE_DETERIORATING_TRENDS");
    expect(report.limitations.join(" ")).toContain("No probability");
    expect("probability" in report).toBe(false);
  });

  it("backtests forecasts on rolling historical windows", () => {
    const result = backtestOutcomeForecast(series("dropped", [1, 2, 3, 4, 5]));
    expect(result.status).toBe("EVALUATED");
    expect(result.evaluatedWindows).toBe(2);
    expect(result.meanAbsoluteError).toBeCloseTo(0, 6);
    expect(result.maximumAbsoluteError).toBeCloseTo(0, 6);
  });

  it("evaluates forecast error against explicit caller-supplied acceptance bounds", () => {
    const result = backtestOutcomeForecast(series("dropped", [1, 2, 3, 4, 5]));
    expect(evaluateForecastErrorBounds(result, {
      maximumMeanAbsoluteError: 0.1,
      maximumSingleAbsoluteError: 0.2,
    }).status).toBe("WITHIN_BOUNDS");
    expect(() => evaluateForecastErrorBounds(result, {
      maximumMeanAbsoluteError: -1,
      maximumSingleAbsoluteError: 1,
    })).toThrow("non-negative");
  });

  it("detects mean shift using explicit drift windows and threshold", () => {
    const result = detectOutcomeDrift(series("dropped", [1, 1, 4, 4]), {
      windowSize: 2,
      absoluteShiftThreshold: 2,
    });
    expect(result.status).toBe("DRIFT_DETECTED");
    expect(result.baselineMean).toBe(1);
    expect(result.recentMean).toBe(4);
    expect(result.absoluteShift).toBe(3);
  });

  it("keeps backtesting and drift indeterminate when history is insufficient or conflicting", () => {
    const short = backtestOutcomeForecast(series("short", [1, 2, 3]));
    expect(short.status).toBe("INSUFFICIENT_EVIDENCE");
    const conflicted: OutcomeMetricSeries = {
      ...series("conflicted", [1, 2, 3, 4]),
      points: series("conflicted", [1, 2, 3, 4]).points.map((point, index) => ({
        ...point,
        evidenceStatus: index === 3 ? "CONFLICTING" as const : "COMPLETE" as const,
      })),
    };
    expect(backtestOutcomeForecast(conflicted).status).toBe("CONFLICTING_EVIDENCE");
    expect(detectOutcomeDrift(conflicted, {
      windowSize: 2,
      absoluteShiftThreshold: 1,
    }).status).toBe("INSUFFICIENT_EVIDENCE");
  });


  it("rejects future-dated observations relative to report generation time", () => {
    const report = generateOutcomeIntelligence({
      reportId: "future-data",
      generatedAtMs: 1500,
      horizonMs: 1000,
      series: [series("future", [1, 2, 3])],
    });
    expect(report.forecasts[0]?.evidenceStatus).toBe("INCOMPLETE");
    expect(report.forecasts[0]?.explanation).toContain("Future-dated");
  });

  it("does not run drift analysis over duplicate timestamps", () => {
    const duplicate: OutcomeMetricSeries = {
      ...series("duplicate-drift", [1, 2, 3, 4]),
      points: [
        { timestampMs: 0, value: 1, evidenceStatus: "COMPLETE", sourceId: "a" },
        { timestampMs: 1000, value: 2, evidenceStatus: "COMPLETE", sourceId: "b" },
        { timestampMs: 1000, value: 3, evidenceStatus: "COMPLETE", sourceId: "c" },
        { timestampMs: 2000, value: 4, evidenceStatus: "COMPLETE", sourceId: "d" },
      ],
    };
    expect(detectOutcomeDrift(duplicate, {
      windowSize: 2,
      absoluteShiftThreshold: 1,
    }).status).toBe("INSUFFICIENT_EVIDENCE");
  });

});
