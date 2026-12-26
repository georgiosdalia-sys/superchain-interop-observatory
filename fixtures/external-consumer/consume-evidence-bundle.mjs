#!/usr/bin/env node
// Minimal independent consumer example. Deliberately imports no SIO library.
import { readFileSync } from "node:fs";

const filename = process.argv[2];
if (!filename) {
  process.stderr.write("Usage: node consume-evidence-bundle.mjs <bundle.json>\n");
  process.exit(2);
}

let bundle;
try {
  bundle = JSON.parse(readFileSync(filename, "utf8"));
} catch {
  process.stderr.write("Invalid JSON evidence bundle\n");
  process.exit(1);
}

const fail = message => {
  process.stderr.write(message + "\n");
  process.exit(1);
};
if (bundle?.bundleType !== "SIO_EVIDENCE_BUNDLE") fail("Unsupported bundle type");
if (bundle?.schemaVersion !== "1.0.0") fail("Unsupported schema version");
if (!bundle.bundleId || !bundle.provenance?.adapterId) fail("Missing bundle provenance");
if (!Array.isArray(bundle.observations)) fail("Missing endpoint observations");
if (!Array.isArray(bundle.graph?.blocks) || !Array.isArray(bundle.graph?.dependencies)) {
  fail("Missing graph arrays");
}
for (const observation of bundle.observations) {
  if (!observation.endpointId || !/^(0|[1-9][0-9]*)$/.test(observation.requestedBlock)) {
    fail("Invalid endpoint observation identity");
  }
  if (!["OBSERVED", "MISSING_BLOCK", "ERROR"].includes(observation.status)) {
    fail("Unknown endpoint observation status");
  }
  if (observation.status === "OBSERVED" &&
      !/^(0|[1-9][0-9]*)$/.test(observation.block?.blockNumber ?? "")) {
    fail("Invalid observed block number");
  }
}

process.stdout.write(JSON.stringify({
  consumer: "independent-reference-consumer",
  schemaVersion: bundle.schemaVersion,
  bundleId: bundle.bundleId,
  blockCount: bundle.graph.blocks.length,
  dependencyCount: bundle.graph.dependencies.length,
  observationCount: bundle.observations.length,
}));
