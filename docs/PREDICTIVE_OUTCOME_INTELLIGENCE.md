# Predictive Outcome Intelligence

M10 builds evidence-bounded trend intelligence from timestamped M9 network
simulation observations. It forecasts operational metrics one explicit
horizon beyond the latest recorded measurement.

## Workflow

1. Convert an M9 `NetworkSimulationReport` into a timestamped metric snapshot
   with `networkReportToOutcomeSnapshot`.
2. Build stable metric histories using `buildOutcomeMetricSeries`.
3. Generate an outcome report with `generateOutcomeIntelligence`.

## Forecast method

- Least-squares linear extrapolation over the supplied history.
- At least three observations with strictly increasing timestamps are required.
- Every observation must be COMPLETE; incomplete or conflicting evidence
  blocks the forecast.
- The metric direction (higher-is-worse, lower-is-worse, or neutral) is
  explicitly declared by the caller.
- The forecast horizon is supplied explicitly.
- Source snapshot IDs are retained in each forecast.

The reported empirical residual envelope is based on in-sample residuals. It
is **not** a statistical confidence interval.

## Trend labels

- `DETERIORATING`: the slope moves in the declared adverse direction.
- `IMPROVING`: the slope moves in the declared favorable direction.
- `STABLE`: slope magnitude is within the configured tolerance.
- `TREND_UPWARD` / `TREND_DOWNWARD`: directional movement for neutral metrics.
- `INDETERMINATE`: insufficient or invalid evidence for a forecast.

## Prediction boundary

This module forecasts operational metrics in the supplied observation
history. It does not estimate event probabilities, predict whether a
reorganization will occur, forecast canonical chain state, or establish
protocol safety, validity, canonicality, or finality. Linear extrapolation
does not model regime changes, seasonality, causal relationships, or external
events. Synthetic simulation data must not be presented as production
historical evidence.
