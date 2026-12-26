# Predictive Outcome Intelligence

M10 turns timestamped M9 network-simulation observations into deterministic,
evidence-bounded trend forecasts. It is designed to expose trajectory changes
without presenting extrapolation as protocol truth.

## Workflow

1. Run a controlled M9 network scenario.
2. Convert its report into a timestamped outcome snapshot with
   `networkReportToOutcomeSnapshot`. The caller supplies the measurement time;
   simulated event time is not treated as wall-clock time.
3. Build metric histories with `buildOutcomeMetricSeries`.
4. Call `generateOutcomeIntelligence` with an explicit forecast horizon.

## Forecast method

Each complete metric series requires at least three observations with unique,
strictly increasing timestamps. The engine fits a least-squares linear trend
and extrapolates one caller-specified horizon beyond the last observation.
The output includes:
- observed sample count and history bounds;
- forecast time and value;
- slope per forecast horizon;
- maximum in-sample absolute residual;
- an empirical residual envelope around the forecast;
- a trend label interpreted using the caller-declared metric direction.

The residual envelope is not a statistical confidence interval. It is a
descriptive bound derived from the supplied in-sample residuals.

## Evidence handling

- Fewer than three observations: INDETERMINATE / INCOMPLETE.
- Missing, incomplete, or stale data: no definitive forecast.
- Conflicting evidence: INDETERMINATE / CONFLICTING.
- Duplicate or non-increasing timestamps: INDETERMINATE.
- Observations later than the report generation time: INDETERMINATE.
- Metric direction is explicit metadata; it is never inferred automatically.

## Interpretation

For metrics declared HIGHER_IS_WORSE, a rising trend is DETERIORATING. For
LOWER_IS_WORSE, a falling trend is DETERIORATING. NEUTRAL metrics can show an
upward or downward trend but do not contribute an adverse signal.

The report's overall signal counts deteriorating trends. It is not a numeric
risk score, probability, or ranking of protocol outcomes.

## Boundaries

This is linear extrapolation of supplied observations, not a causal model. It
does not model regime changes, seasonality, external events, or protocol state.
It does not estimate probability of reorganization, failure, or finality, and
does not establish canonicality, validity, safety, or finality. Forecast
quality depends on the completeness, consistency, and representativeness of
the source history.

## Backtesting and drift monitoring

`backtestOutcomeForecast` performs a rolling-origin, one-step-ahead
backtest: each training window uses only earlier observations and is compared
with the next recorded value. It reports mean and maximum absolute error.
`evaluateForecastErrorBounds` compares those values with explicit
caller-supplied maximum error thresholds; no default acceptance limit is
silently selected.

`detectOutcomeDrift` compares the mean of a fixed-size initial window with
the mean of a fixed-size recent window. It reports the measured shift and
caller-supplied absolute threshold. This is a transparent mean-shift
diagnostic, not a statistical change-point significance test.

Backtest and drift outputs remain indeterminate when the history is
insufficient or evidence is conflicting/incomplete. Historical error and
mean-shift diagnostics are monitoring aids, not guarantees of future model
performance.
