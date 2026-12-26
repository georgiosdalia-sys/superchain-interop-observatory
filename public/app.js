const list = document.querySelector("#passports");
const status = document.querySelector("#status");
const chain = document.querySelector("#chain");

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

document.querySelector("#refresh").addEventListener("click", load);
chain.addEventListener("keydown", event => {
  if (event.key === "Enter") load();
});
