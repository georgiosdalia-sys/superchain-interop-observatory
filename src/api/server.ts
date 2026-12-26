import { readFile } from "node:fs/promises";

import {
  PublicObservatoryReadModel,
  RESILIENCE_PASSPORT_SCHEMA_VERSION,
  type ResiliencePassport,
} from "./v1/resilience-passport.js";
import { createPublicObservatoryServer } from "./v1/http-server.js";
import { isPublicOutcomeReport, PublicOutcomeReadModel } from "./v1/outcome-report.js";

function isPassport(value: unknown): value is ResiliencePassport {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return item.passportType === "SIO_RESILIENCE_PASSPORT" &&
    item.schemaVersion === RESILIENCE_PASSPORT_SCHEMA_VERSION &&
    typeof item.passportId === "string" && item.passportId.length > 0 &&
    typeof item.issuedAt === "string" && Number.isFinite(Date.parse(item.issuedAt)) &&
    typeof item.subject === "object" && item.subject !== null &&
    Array.isArray((item.subject as Record<string, unknown>).chainIds) &&
    Array.isArray((item.subject as Record<string, unknown>).blocks) &&
    typeof item.scenario === "object" && item.scenario !== null &&
    ["EXPOSURE_IDENTIFIED", "NO_EXPOSURE_OBSERVED", "INCOMPLETE"].includes(String(item.assessment)) &&
    ["COMPLETE", "INCOMPLETE"].includes(String(item.evidenceCompleteness)) &&
    Array.isArray(item.evidenceReferences) &&
    Array.isArray(item.assumptions) &&
    Array.isArray(item.limitations);
}

async function main(): Promise<void> {
  const dataPath = process.env.SIO_PASSPORTS_FILE ?? "public/passports.json";
  const raw = await readFile(dataPath, "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isPassport)) {
    throw new Error("Passport data file must contain an array of valid v1.0.0 Resilience Passports");
  }

  const readModel = new PublicObservatoryReadModel(parsed);
  const outcomePath = process.env.SIO_OUTCOME_REPORTS_FILE;
  let outcomeReports: unknown[] = [];
  if (outcomePath) {
    const outcomeRaw = await readFile(outcomePath, "utf8");
    const outcomeParsed: unknown = JSON.parse(outcomeRaw);
    if (!Array.isArray(outcomeParsed) || !outcomeParsed.every(isPublicOutcomeReport)) {
      throw new Error("Outcome report data file must contain an array of valid v1.0.0 public outcome reports");
    }
    outcomeReports = outcomeParsed;
  }
  const outcomeReadModel = outcomePath
    ? new PublicOutcomeReadModel(outcomeReports as import("./v1/outcome-report.js").PublicOutcomeReport[])
    : undefined;
  const server = createPublicObservatoryServer(readModel, outcomeReadModel);
  const port = Number(process.env.PORT ?? "3000");
  const host = process.env.HOST ?? "127.0.0.1";
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("PORT must be an integer between 0 and 65535");
  }

  server.listen(port, host, () => {
    const address = server.address();
    const actualPort = address && typeof address !== "string" ? address.port : port;
    process.stdout.write(`Superchain Interop Observatory listening on http://${host}:${actualPort}\n`);
    process.stdout.write(`Loaded ${parsed.length} Resilience Passport(s) from configured data file.\n`);
    process.stdout.write(`Loaded ${outcomeReports.length} public Outcome Report(s).\n`);
    process.stdout.write(`Loaded ${outcomeReports.length} public Outcome Report(s).\n`);
  });
}

main().catch(error => {
  process.stderr.write((error instanceof Error ? error.message : "Startup failed") + "\n");
  process.exitCode = 1;
});
