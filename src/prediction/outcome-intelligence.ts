import type { NetworkSimulationReport } from "../simulation/network/resilience-network.js";

export type OutcomeDirection = "HIGHER_IS_WORSE" | "LOWER_IS_WORSE" | "NEUTRAL";
export type OutcomeTrend =
  | "DETERIORATING"
  | "IMPROVING"
  | "STABLE"
  | "TREND_UPWARD"
  | "TREND_DOWNWARD"
  | "INDETERMINATE";

export interface OutcomeMetricDefinition {
  key: string;
  unit: string;
  direction: OutcomeDirection;
}
export interface OutcomeMetricPoint {
  timestampMs: number;
  value: number;
  evidenceStatus: "COMPLETE" | "INCOMPLETE" | "CONFLICTING";
  sourceId: string;
}
export interface OutcomeMetricSeries extends OutcomeMetricDefinition {
  points: readonly OutcomeMetricPoint[];
}
export interface OutcomeForecast {
  metricKey: string;
  unit: string;
  direction: OutcomeDirection;
  trend: OutcomeTrend;
  observedPointCount: number;
  historyStartMs: number | null;
  historyEndMs: number | null;
  forecastAtMs: number | null;
  forecastValue: number | null;
  empiricalResidualLower: number | null;
  empiricalResidualUpper: number | null;
  slopePerHorizon: number | null;
  maximumAbsoluteResidual: number | null;
  evidenceStatus: "COMPLETE" | "INCOMPLETE" | "CONFLICTING";
  explanation: string;
  limitations: string[];
}
export interface OutcomeIntelligenceReport {
  reportId: string;
  generatedAtMs: number;
  horizonMs: number;
  overallSignal:
    | "SINGLE_DETERIORATING_TREND"
    | "MULTIPLE_DETERIORATING_TRENDS"
    | "NO_DETERIORATING_TREND"
    | "INSUFFICIENT_EVIDENCE";
  forecasts: OutcomeForecast[];
  assumptions: string[];
  limitations: string[];
}

export interface NetworkOutcomeSnapshot {
  snapshotId: string;
  measuredAtMs: number;
  metrics: Array<{
    key: string;
    unit: string;
    direction: OutcomeDirection;
    value: number;
    evidenceStatus: "COMPLETE" | "INCOMPLETE" | "CONFLICTING";
  }>;
}

/**
 * Converts one M9 simulation report into descriptive metrics. The caller
 * supplies the measurement time; simulation event time is not wall-clock time.
 */
export function networkReportToOutcomeSnapshot(
  report: NetworkSimulationReport,
  snapshotId: string,
  measuredAtMs: number,
): NetworkOutcomeSnapshot {
  if (!snapshotId.trim()) throw new Error("Snapshot ID is required");
  if (!Number.isFinite(measuredAtMs) || measuredAtMs < 0) {
    throw new Error("Measurement timestamp must be non-negative");
  }
  const offlineNodeCount = report.nodeStates.filter(node => !node.online).length;
  const divergentChainCount = report.convergence.filter(item =>
    item.distinctHighestHashes.length > 1,
  ).length;
  const unconvergedChainCount = report.convergence.filter(item => !item.converged).length;
  const completeness = report.nodeStates.length === 0 ||
    report.convergence.some(item => item.highestObservedBlockNumber === null)
    ? "INCOMPLETE" as const
    : "COMPLETE" as const;
  return {
    snapshotId,
    measuredAtMs,
    metrics: [
      {
        key: "network.dropped_deliveries",
        unit: "deliveries",
        direction: "HIGHER_IS_WORSE",
        value: report.deliveryMetrics.droppedDeliveries,
        evidenceStatus: "COMPLETE",
      },
      {
        key: "network.offline_nodes",
        unit: "nodes",
        direction: "HIGHER_IS_WORSE",
        value: offlineNodeCount,
        evidenceStatus: "COMPLETE",
      },
      {
        key: "network.divergent_chains",
        unit: "chains",
        direction: "HIGHER_IS_WORSE",
        value: divergentChainCount,
        evidenceStatus: "COMPLETE",
      },
      {
        key: "network.unconverged_chains",
        unit: "chains",
        direction: "HIGHER_IS_WORSE",
        value: unconvergedChainCount,
        evidenceStatus: completeness,
      },
      {
        key: "network.successful_deliveries",
        unit: "deliveries",
        direction: "NEUTRAL",
        value: report.deliveryMetrics.successfulDeliveries,
        evidenceStatus: "COMPLETE",
      },
    ],
  };
}

export function buildOutcomeMetricSeries(
  snapshots: readonly NetworkOutcomeSnapshot[],
): OutcomeMetricSeries[] {
  const snapshotIds = snapshots.map(snapshot => snapshot.snapshotId);
  if (new Set(snapshotIds).size !== snapshotIds.length) {
    throw new Error("Snapshot IDs must be unique");
  }
  const byMetric = new Map<string, OutcomeMetricSeries>();
  for (const snapshot of snapshots) {
    for (const metric of snapshot.metrics) {
      const current = byMetric.get(metric.key);
      if (current && (current.unit !== metric.unit || current.direction !== metric.direction)) {
        throw new Error("Metric definition changed within the observation history");
      }
      const series = current ?? {
        key: metric.key,
        unit: metric.unit,
        direction: metric.direction,
        points: [],
      };
      (series.points as OutcomeMetricPoint[]).push({
        timestampMs: snapshot.measuredAtMs,
        value: metric.value,
        evidenceStatus: metric.evidenceStatus,
        sourceId: snapshot.snapshotId,
      });
      byMetric.set(metric.key, series);
    }
  }
  return [...byMetric.values()]
    .map(series => ({
      ...series,
      points: [...series.points].sort((a, b) =>
        a.timestampMs - b.timestampMs || a.sourceId.localeCompare(b.sourceId),
      ),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

function classifyTrend(
  slope: number,
  direction: OutcomeDirection,
  epsilon: number,
): OutcomeTrend {
  if (Math.abs(slope) <= epsilon) return "STABLE";
  if (direction === "NEUTRAL") return slope > 0 ? "TREND_UPWARD" : "TREND_DOWNWARD";
  const deteriorating = direction === "HIGHER_IS_WORSE" ? slope > 0 : slope < 0;
  return deteriorating ? "DETERIORATING" : "IMPROVING";
}

function forecastSeries(
  series: OutcomeMetricSeries,
  horizonMs: number,
  epsilon: number,
  asOfMs?: number,
): OutcomeForecast {
  const points = [...series.points].sort((a, b) => a.timestampMs - b.timestampMs);
  const base = {
    metricKey: series.key,
    unit: series.unit,
    direction: series.direction,
    observedPointCount: points.length,
    historyStartMs: points[0]?.timestampMs ?? null,
    historyEndMs: points[points.length - 1]?.timestampMs ?? null,
    forecastAtMs: null,
    forecastValue: null,
    empiricalResidualLower: null,
    empiricalResidualUpper: null,
    slopePerHorizon: null,
    maximumAbsoluteResidual: null,
    evidenceStatus: "COMPLETE" as const,
    trend: "INDETERMINATE" as const,
    explanation: "",
    limitations: [
      "This is deterministic linear extrapolation of the supplied history, not a probability estimate.",
      "The empirical residual envelope is not a statistical confidence interval.",
      "Forecast validity depends on the historical regime remaining sufficiently similar.",
    ],
  };
  if (points.length < 3) {
    return { ...base, evidenceStatus: "INCOMPLETE", explanation: "At least three observations are required." };
  }
  if (asOfMs !== undefined && points.some(point => point.timestampMs > asOfMs)) {
    return { ...base, evidenceStatus: "INCOMPLETE", explanation: "Future-dated observations cannot be used for a forecast." };
  }
  if (points.some(point => point.evidenceStatus !== "COMPLETE")) {
    const status = points.some(point => point.evidenceStatus === "CONFLICTING")
      ? "CONFLICTING" as const
      : "INCOMPLETE" as const;
    return {
      ...base,
      evidenceStatus: status,
      explanation: "Incomplete or conflicting source evidence prevents a forecast.",
    };
  }
  if (points.some(point => !Number.isFinite(point.value) || !Number.isFinite(point.timestampMs))) {
    return { ...base, evidenceStatus: "INCOMPLETE", explanation: "Non-finite observations prevent a forecast." };
  }
  if (points.some((point, index) => index > 0 && point.timestampMs <= points[index - 1]!.timestampMs)) {
    return { ...base, evidenceStatus: "INCOMPLETE", explanation: "Observation timestamps must be unique and strictly increasing." };
  }

  const origin = points[0]!.timestampMs;
  const xs = points.map(point => (point.timestampMs - origin) / horizonMs);
  const ys = points.map(point => point.value);
  const meanX = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / ys.length;
  const denominator = xs.reduce((sum, value) => sum + (value - meanX) ** 2, 0);
  if (denominator === 0) {
    return { ...base, evidenceStatus: "INCOMPLETE", explanation: "Observation timestamps do not span a measurable interval." };
  }
  const slope = xs.reduce((sum, value, index) =>
    sum + (value - meanX) * (ys[index]! - meanY), 0) / denominator;
  const intercept = meanY - slope * meanX;
  const residuals = xs.map((x, index) => ys[index]! - (intercept + slope * x));
  const maxResidual = Math.max(...residuals.map(value => Math.abs(value)));
  const lastX = (points[points.length - 1]!.timestampMs - origin) / horizonMs;
  const forecastValue = intercept + slope * (lastX + 1);
  const forecastAtMs = points[points.length - 1]!.timestampMs + horizonMs;
  const trend = classifyTrend(slope, series.direction, epsilon);

  return {
    ...base,
    trend,
    evidenceStatus: "COMPLETE",
    forecastAtMs,
    forecastValue,
    empiricalResidualLower: forecastValue - maxResidual,
    empiricalResidualUpper: forecastValue + maxResidual,
    slopePerHorizon: slope,
    maximumAbsoluteResidual: maxResidual,
    explanation: trend === "DETERIORATING"
      ? "The observed metric trend is deteriorating under its declared direction."
      : trend === "IMPROVING"
        ? "The observed metric trend is improving under its declared direction."
        : trend === "STABLE"
          ? "The observed metric is stable within the configured slope tolerance."
          : "The observed metric has a directional trend; no adverse meaning is assigned.",
  };
}

/**
 * Forecasts one horizon beyond the last point using least-squares linear
 * extrapolation. It emits no event probability, protocol outcome, or guarantee.
 */
export function generateOutcomeIntelligence(
  input: {
    reportId: string;
    generatedAtMs: number;
    horizonMs: number;
    slopeEpsilon?: number;
    series: readonly OutcomeMetricSeries[];
  },
): OutcomeIntelligenceReport {
  if (!input.reportId.trim()) throw new Error("Report ID is required");
  if (!Number.isFinite(input.generatedAtMs) || input.generatedAtMs < 0) {
    throw new Error("Generated timestamp must be non-negative");
  }
  if (!Number.isFinite(input.horizonMs) || input.horizonMs <= 0) {
    throw new Error("Forecast horizon must be positive");
  }
  const epsilon = input.slopeEpsilon ?? 0.000001;
  if (!Number.isFinite(epsilon) || epsilon < 0) {
    throw new Error("Slope epsilon must be non-negative");
  }
  const keys = input.series.map(series => series.key);
  if (new Set(keys).size !== keys.length) throw new Error("Metric series keys must be unique");

  const forecasts = [...input.series]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(series => forecastSeries(series, input.horizonMs, epsilon, input.generatedAtMs));
  const deterioratingCount = forecasts.filter(item => item.trend === "DETERIORATING").length;
  const sufficient = forecasts.some(item => item.evidenceStatus === "COMPLETE" && item.trend !== "INDETERMINATE");
  const overallSignal = !sufficient
    ? "INSUFFICIENT_EVIDENCE" as const
    : deterioratingCount > 1
      ? "MULTIPLE_DETERIORATING_TRENDS" as const
      : deterioratingCount === 1
        ? "SINGLE_DETERIORATING_TREND" as const
        : "NO_DETERIORATING_TREND" as const;

  return {
    reportId: input.reportId,
    generatedAtMs: input.generatedAtMs,
    horizonMs: input.horizonMs,
    overallSignal,
    forecasts,
    assumptions: [
      "Forecasts use only the explicitly supplied, timestamped observation history.",
      "Metric direction is declared by the caller and is not inferred from correlation.",
      "A forecast is one horizon beyond the most recent observation.",
      "The empirical residual envelope is derived from in-sample residuals only.",
    ],
    limitations: [
      "Linear extrapolation does not model regime changes, seasonality, causal relationships, or external events.",
      "No probability of failure, reorganization, or protocol outcome is calculated.",
      "Forecasts do not establish canonicality, validity, safety, or finality.",
      "Insufficient, stale, incomplete, or conflicting evidence must not be interpreted as a definitive prediction.",
    ],
  };
}


export interface ForecastBacktestWindow {
  trainingPointCount: number;
  forecastAtMs: number;
  actualValue: number;
  forecastValue: number;
  absoluteError: number;
  signedError: number;
}
export interface ForecastBacktestReport {
  metricKey: string;
  status: "EVALUATED" | "INSUFFICIENT_EVIDENCE" | "CONFLICTING_EVIDENCE";
  evaluatedWindows: number;
  meanAbsoluteError: number | null;
  maximumAbsoluteError: number | null;
  windows: ForecastBacktestWindow[];
  limitations: string[];
}

/**
 * Rolling-origin, one-step-ahead backtest. Each forecast uses only earlier
 * points and is evaluated only at the next recorded timestamp.
 */
export function backtestOutcomeForecast(
  series: OutcomeMetricSeries,
): ForecastBacktestReport {
  const points = [...series.points].sort((a, b) => a.timestampMs - b.timestampMs);
  const empty = {
    metricKey: series.key,
    status: "INSUFFICIENT_EVIDENCE" as const,
    evaluatedWindows: 0,
    meanAbsoluteError: null,
    maximumAbsoluteError: null,
    windows: [],
    limitations: [
      "Rolling-origin backtest evaluates recorded next observations only.",
      "Historical forecast error does not guarantee future forecast accuracy.",
      "Backtest windows may overlap and are not independent samples.",
    ],
  };
  if (points.some(point => point.evidenceStatus === "CONFLICTING")) {
    return { ...empty, status: "CONFLICTING_EVIDENCE" };
  }
  if (points.length < 4 || points.some(point => point.evidenceStatus !== "COMPLETE")) {
    return empty;
  }
  if (points.some((point, index) =>
    !Number.isFinite(point.value) || !Number.isFinite(point.timestampMs) ||
    (index > 0 && point.timestampMs <= points[index - 1]!.timestampMs),
  )) return empty;

  const windows: ForecastBacktestWindow[] = [];
  for (let end = 2; end < points.length - 1; end++) {
    const training = points.slice(0, end + 1);
    const next = points[end + 1]!;
    const horizon = next.timestampMs - training[training.length - 1]!.timestampMs;
    const forecast = forecastSeries({
      ...series,
      points: training,
    }, horizon, 0.000001, next.timestampMs);
    if (forecast.forecastValue === null) continue;
    const signedError = forecast.forecastValue - next.value;
    windows.push({
      trainingPointCount: training.length,
      forecastAtMs: next.timestampMs,
      actualValue: next.value,
      forecastValue: forecast.forecastValue,
      absoluteError: Math.abs(signedError),
      signedError,
    });
  }
  if (windows.length === 0) return empty;
  const errors = windows.map(window => window.absoluteError);
  return {
    metricKey: series.key,
    status: "EVALUATED",
    evaluatedWindows: windows.length,
    meanAbsoluteError: errors.reduce((sum, value) => sum + value, 0) / errors.length,
    maximumAbsoluteError: Math.max(...errors),
    windows,
    limitations: [
      "Rolling-origin backtest evaluates recorded next observations only.",
      "Historical forecast error does not guarantee future forecast accuracy.",
      "Backtest windows may overlap and are not independent samples.",
    ],
  };
}

export interface ForecastErrorAcceptance {
  status: "WITHIN_BOUNDS" | "EXCEEDS_BOUNDS" | "INSUFFICIENT_EVIDENCE";
  maximumMeanAbsoluteError: number;
  maximumSingleAbsoluteError: number;
  observedMeanAbsoluteError: number | null;
  observedMaximumAbsoluteError: number | null;
}

/** Applies explicit caller-supplied error bounds; no hidden threshold is used. */
export function evaluateForecastErrorBounds(
  backtest: ForecastBacktestReport,
  bounds: {
    maximumMeanAbsoluteError: number;
    maximumSingleAbsoluteError: number;
  },
): ForecastErrorAcceptance {
  if (!Number.isFinite(bounds.maximumMeanAbsoluteError) ||
      bounds.maximumMeanAbsoluteError < 0 ||
      !Number.isFinite(bounds.maximumSingleAbsoluteError) ||
      bounds.maximumSingleAbsoluteError < 0) {
    throw new Error("Forecast error bounds must be finite and non-negative");
  }
  if (backtest.status !== "EVALUATED" ||
      backtest.meanAbsoluteError === null ||
      backtest.maximumAbsoluteError === null) {
    return {
      status: "INSUFFICIENT_EVIDENCE",
      ...bounds,
      observedMeanAbsoluteError: backtest.meanAbsoluteError,
      observedMaximumAbsoluteError: backtest.maximumAbsoluteError,
    };
  }
  const status = backtest.meanAbsoluteError <= bounds.maximumMeanAbsoluteError &&
    backtest.maximumAbsoluteError <= bounds.maximumSingleAbsoluteError
    ? "WITHIN_BOUNDS" as const
    : "EXCEEDS_BOUNDS" as const;
  return {
    status,
    ...bounds,
    observedMeanAbsoluteError: backtest.meanAbsoluteError,
    observedMaximumAbsoluteError: backtest.maximumAbsoluteError,
  };
}

export interface OutcomeDriftReport {
  metricKey: string;
  status: "DRIFT_DETECTED" | "WITHIN_THRESHOLD" | "INSUFFICIENT_EVIDENCE";
  baselineMean: number | null;
  recentMean: number | null;
  absoluteShift: number | null;
  threshold: number;
  baselinePointCount: number;
  recentPointCount: number;
}

/**
 * Compares the first and last fixed-size windows. This is a transparent
 * mean-shift diagnostic, not a statistical change-point significance test.
 */
export function detectOutcomeDrift(
  series: OutcomeMetricSeries,
  input: { windowSize: number; absoluteShiftThreshold: number },
): OutcomeDriftReport {
  if (!Number.isInteger(input.windowSize) || input.windowSize < 2) {
    throw new Error("Drift window size must be an integer of at least two");
  }
  if (!Number.isFinite(input.absoluteShiftThreshold) || input.absoluteShiftThreshold < 0) {
    throw new Error("Drift threshold must be finite and non-negative");
  }
  const points = [...series.points].sort((a, b) => a.timestampMs - b.timestampMs);
  const base = {
    metricKey: series.key,
    baselineMean: null,
    recentMean: null,
    absoluteShift: null,
    threshold: input.absoluteShiftThreshold,
    baselinePointCount: 0,
    recentPointCount: 0,
  };
  if (points.length < input.windowSize * 2 ||
      points.some((point, index) => point.evidenceStatus !== "COMPLETE" ||
        !Number.isFinite(point.value) || !Number.isFinite(point.timestampMs) ||
        (index > 0 && point.timestampMs <= points[index - 1]!.timestampMs))) {
    return { ...base, status: "INSUFFICIENT_EVIDENCE" };
  }
  const baseline = points.slice(0, input.windowSize);
  const recent = points.slice(-input.windowSize);
  const mean = (values: readonly OutcomeMetricPoint[]) =>
    values.reduce((sum, point) => sum + point.value, 0) / values.length;
  const baselineMean = mean(baseline);
  const recentMean = mean(recent);
  const absoluteShift = Math.abs(recentMean - baselineMean);
  return {
    ...base,
    status: absoluteShift > input.absoluteShiftThreshold
      ? "DRIFT_DETECTED"
      : "WITHIN_THRESHOLD",
    baselineMean,
    recentMean,
    absoluteShift,
    baselinePointCount: baseline.length,
    recentPointCount: recent.length,
  };
}
