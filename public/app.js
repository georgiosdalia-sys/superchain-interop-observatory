
const networks = document.querySelector("#networks");
const networkStatus = document.querySelector("#network-status");

async function loadNetworkStatus() {
  networkStatus.textContent = "Checking configured public OP Stack RPC endpoints…";
  try {
    const response = await fetch("/api/v1/network-status");
    if (!response.ok) throw new Error("API returned HTTP " + response.status);
    const data = await response.json();
    networks.replaceChildren();
    for (const network of data.networks) {
      const card = document.createElement("article");
      node("span", network.status, card).className = "state";
      node("h3", network.name, card);
      node("p", "Expected chain ID: " + network.expectedChainId, card);
      node("p", "Observed chain ID: " + (network.observedChainId ?? "Unavailable"), card);
      node("p", "Latest observed block: " + (network.latestBlock ?? "Unavailable"), card);
      if (network.error) node("p", "Endpoint response: " + network.error, card);
      node("p", "Observed: " + network.observedAt, card);
      networks.append(card);
    }
    networkStatus.textContent = data.networks.length + " network endpoint(s) checked · " + data.observedAt;
  } catch (error) {
    networks.replaceChildren();
    networkStatus.textContent = "Unable to check RPC endpoints: " +
      (error instanceof Error ? error.message : "unknown error");
  }
}

const list = document.querySelector("#passports");
const status = document.querySelector("#status");
const chain = document.querySelector("#chain");
const outcomes = document.querySelector("#outcomes");
const outcomeStatus = document.querySelector("#outcome-status");

function node(tag, value, parent) {
  const element = document.createElement(tag);
  element.textContent = value == null ? "" : String(value);
  parent.append(element);
  return element;
}

function render(passports) {
  list.replaceChildren();
  for (const passport of passports) {
    const card = document.createElement("article");
    node("span", passport.assessment, card).className = "state";
    node("h2", passport.passportId, card);
    node("p", passport.scenario.description, card);
    const metrics = document.createElement("dl");
    for (const [label, value] of [
      ["Chains", passport.subject.chainIds.join(", ")],
      ["Evidence", passport.evidenceCompleteness],
      ["Impacted blocks", passport.dependencyExposure.impactedBlockCount],
      ["Confirmed dependencies", passport.dependencyExposure.confirmedDependencyCount],
      ["Uncertain dependencies", passport.dependencyExposure.uncertainDependencyCount],
      ["Projection", passport.conditionalProjection.status]
    ]) {
      const wrapper = document.createElement("div");
      node("dt", label, wrapper);
      node("dd", value, wrapper);
      metrics.append(wrapper);
    }
    card.append(metrics);
    node("p", passport.conditionalProjection.statement, card);
    const details = document.createElement("details");
    node("summary", "Evidence and limitations", details);
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify({
      evidenceReferences: passport.evidenceReferences,
      assumptions: passport.assumptions,
      limitations: passport.limitations
    }, null, 2);
    details.append(pre);
    card.append(details);
    list.append(card);
  }
}

async function load() {
  status.textContent = "Loading published passports…";
  try {
    const query = new URLSearchParams({ limit: "100" });
    if (chain.value.trim()) query.set("chainId", chain.value.trim());
    const response = await fetch("/api/v1/resilience-passports?" + query);
    if (!response.ok) throw new Error("API returned HTTP " + response.status);
    const data = await response.json();
    render(data.items);
    status.textContent = data.total + " passport(s) available · API " + data.apiVersion;
  } catch (error) {
    list.replaceChildren();
    status.textContent = "Unable to load passports: " +
      (error instanceof Error ? error.message : "unknown error");
  }
}

document.querySelector("#refresh").addEventListener("click", () => { load(); loadOutcomes(); loadNetworkStatus(); });
chain.addEventListener("keydown", event => {
  if (event.key === "Enter") load();
});

function renderOutcomeReports(reports) {
  outcomes.replaceChildren();
  for (const envelope of reports) {
    const report = envelope.report;
    const card = document.createElement("article");
    node("span", report.overallSignal, card).className = "state";
    node("h3", report.reportId, card);
    node("p", "Generated: " + new Date(report.generatedAtMs).toISOString(), card);
    node("p", "Forecast horizon: " + report.horizonMs + " ms", card);
    const metrics = document.createElement("dl");
    for (const forecast of report.forecasts) {
      const wrapper = document.createElement("div");
      node("dt", forecast.metricKey + " · " + forecast.trend, wrapper);
      const value = forecast.forecastValue === null
        ? "Unavailable"
        : String(forecast.forecastValue) + " " + forecast.unit;
      node("dd", value + " · evidence: " + forecast.evidenceStatus, wrapper);
      metrics.append(wrapper);
    }
    card.append(metrics);
    const details = document.createElement("details");
    node("summary", "Assumptions and limitations", details);
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify({
      forecasts: report.forecasts,
      assumptions: report.assumptions,
      limitations: report.limitations
    }, null, 2);
    details.append(pre);
    card.append(details);
    outcomes.append(card);
  }
}

async function loadOutcomes() {
  outcomeStatus.textContent = "Loading public outcome reports…";
  try {
    const response = await fetch("/api/v1/outcome-reports?limit=100");
    if (response.status === 503) {
      outcomes.replaceChildren();
      outcomeStatus.textContent = "Outcome report dataset is not configured on this deployment.";
      return;
    }
    if (!response.ok) throw new Error("API returned HTTP " + response.status);
    const data = await response.json();
    renderOutcomeReports(data.items);
    outcomeStatus.textContent = data.total + " outcome report(s) available · API " + data.apiVersion;
  } catch (error) {
    outcomes.replaceChildren();
    outcomeStatus.textContent = "Unable to load outcome reports: " +
      (error instanceof Error ? error.message : "unknown error");
  }
}

loadOutcomes();
loadNetworkStatus();
