import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { collectRpcNetworkStatus } from "./rpc-network-observer.js";
import { observeConfiguredBlock } from "./block-observation.js";

import { PublicOutcomeReadModel, type OutcomeReportListQuery } from "./outcome-report.js";

import {
  PublicObservatoryReadModel,
  type PassportListQuery,
} from "./resilience-passport.js";

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  });
  response.end(response.req.method === "HEAD" ? undefined : JSON.stringify(body, (_key, value) =>
    typeof value === "bigint" ? value.toString() : value,
  ));
}

function parseInteger(value: string | null, fallback: number): number {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) throw new Error("Pagination values must be non-negative integers");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error("Pagination value is outside the safe integer range");
  return parsed;
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  readModel: PublicObservatoryReadModel,
  outcomeReadModel?: PublicOutcomeReadModel,
): Promise<void> {
  const method = request.method ?? "GET";
  if (method !== "GET" && method !== "HEAD") {
    response.setHeader("allow", "GET, HEAD");
    sendJson(response, 405, { error: "METHOD_NOT_ALLOWED", message: "Only GET and HEAD are supported." });
    return;
  }

  const url = new URL(request.url ?? "/", "http://localhost");
  const staticAssets: Record<string, { path: string; contentType: string }> = {
    "/app.js": { path: "public/app.js", contentType: "text/javascript; charset=utf-8" },
    "/styles.css": { path: "public/styles.css", contentType: "text/css; charset=utf-8" },
  };
  const asset = staticAssets[url.pathname];
  if (asset) {
    try {
      const content = await readFile(resolve(process.cwd(), asset.path));
      response.writeHead(200, {
        "content-type": asset.contentType,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
        "referrer-policy": "no-referrer",
        "permissions-policy": "camera=(), microphone=(), geolocation=()",
      });
      response.end(method === "HEAD" ? undefined : content);
    } catch {
      sendJson(response, 404, { error: "ASSET_NOT_FOUND" });
    }
    return;
  }
  if (url.pathname === "/") {
    try {
      const html = await readFile(resolve(process.cwd(), "public/index.html"), "utf8");
      response.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
        "referrer-policy": "no-referrer",
        "permissions-policy": "camera=(), microphone=(), geolocation=()",
        "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      response.end(method === "HEAD" ? undefined : html);
    } catch {
      sendJson(response, 503, { error: "OBSERVATORY_UI_UNAVAILABLE" });
    }
    return;
  }
  const outcomePath = "/api/v1/outcome-reports";
  if (url.pathname === outcomePath) {
    if (!outcomeReadModel) {
      sendJson(response, 503, { error: "OUTCOME_REPORTS_UNAVAILABLE" });
      return;
    }
    try {
      const query: OutcomeReportListQuery = {
        ...(url.searchParams.has("metricKey")
          ? { metricKey: url.searchParams.get("metricKey") ?? "" }
          : {}),
        limit: parseInteger(url.searchParams.get("limit"), 50),
        offset: parseInteger(url.searchParams.get("offset"), 0),
      };
      sendJson(response, 200, outcomeReadModel.listReports(query));
    } catch (error) {
      sendJson(response, 400, {
        error: "INVALID_QUERY",
        message: error instanceof Error ? error.message : "Invalid query",
      });
    }
    return;
  }
  const outcomeDetailPrefix = outcomePath + "/";
  if (url.pathname.startsWith(outcomeDetailPrefix)) {
    if (!outcomeReadModel) {
      sendJson(response, 503, { error: "OUTCOME_REPORTS_UNAVAILABLE" });
      return;
    }
    let reportId: string;
    try {
      reportId = decodeURIComponent(url.pathname.slice(outcomeDetailPrefix.length));
    } catch {
      sendJson(response, 400, { error: "INVALID_REPORT_ID" });
      return;
    }
    if (!reportId || reportId.includes("/")) {
      sendJson(response, 400, { error: "INVALID_REPORT_ID" });
      return;
    }
    const report = outcomeReadModel.getReport(reportId);
    if (!report) {
      sendJson(response, 404, { error: "OUTCOME_REPORT_NOT_FOUND", reportId });
      return;
    }
    sendJson(response, 200, report);
    return;
  }

  const collectionPath = "/api/v1/resilience-passports";
  if (url.pathname === "/api/v1/block-observations") {
    const chainId = url.searchParams.get("chainId");
    const block = url.searchParams.get("block") ?? "latest";
    if (!chainId || !/^(0x[0-9a-f]+|[0-9]+)$/i.test(chainId)) {
      sendJson(response, 400, {
        error: "INVALID_QUERY",
        message: "chainId must be a decimal or hexadecimal chain identifier.",
      });
      return;
    }
    try {
      const result = await observeConfiguredBlock(chainId, block);
      if (result.status === "NOT_CONFIGURED") {
        sendJson(response, 503, {
          error: "BLOCK_OBSERVATION_NOT_CONFIGURED",
          message: "Configure SIO_OBSERVATION_CHAINS_JSON with trusted read-only RPC endpoints.",
        });
        return;
      }
      if (result.status === "CHAIN_NOT_CONFIGURED") {
        sendJson(response, 404, {
          error: "CHAIN_NOT_CONFIGURED",
          configuredChainIds: result.configuredChainIds,
        });
        return;
      }
      sendJson(response, 200, {
        apiVersion: "v1",
        interpretation: "Independent RPC endpoint observations for the requested block; agreement does not prove canonicality, validity, safety, or finality.",
        ...result.observation,
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "INVALID_OBSERVATION_REQUEST",
        message: error instanceof Error ? error.message : "Invalid block observation request",
      });
    }
    return;
  }
  if (url.pathname === "/api/v1/network-status") {
    const networks = await collectRpcNetworkStatus();
    sendJson(response, 200, {
      apiVersion: "v1",
      observedAt: new Date().toISOString(),
      interpretation: "Live read-only RPC endpoint observations; not canonicality, safety, or finality proofs.",
      networks,
    });
    return;
  }
  if (url.pathname === "/healthz") {
    sendJson(response, 200, { status: "ok", apiVersion: "v1" });
    return;
  }
  if (url.pathname === "/readyz") {
    sendJson(response, 200, {
      status: "ready",
      apiVersion: "v1",
      passportCount: readModel.listPassports({ limit: 100 }).total,
      outcomeReportCount: outcomeReadModel?.listReports({ limit: 100 }).total ?? 0,
    });
    return;
  }
  if (url.pathname === collectionPath) {
    try {
      const query: PassportListQuery = {
        ...(url.searchParams.has("chainId")
          ? { chainId: url.searchParams.get("chainId") ?? "" }
          : {}),
        limit: parseInteger(url.searchParams.get("limit"), 50),
        offset: parseInteger(url.searchParams.get("offset"), 0),
      };
      sendJson(response, 200, readModel.listPassports(query));
    } catch (error) {
      sendJson(response, 400, {
        error: "INVALID_QUERY",
        message: error instanceof Error ? error.message : "Invalid query",
      });
    }
    return;
  }

  const detailPrefix = collectionPath + "/";
  if (url.pathname.startsWith(detailPrefix)) {
    let passportId: string;
    try {
      passportId = decodeURIComponent(url.pathname.slice(detailPrefix.length));
    } catch {
      sendJson(response, 400, { error: "INVALID_PASSPORT_ID" });
      return;
    }
    if (!passportId || passportId.includes("/")) {
      sendJson(response, 400, { error: "INVALID_PASSPORT_ID" });
      return;
    }
    const passport = readModel.getPassport(passportId);
    if (!passport) {
      sendJson(response, 404, { error: "PASSPORT_NOT_FOUND", passportId });
      return;
    }
    sendJson(response, 200, passport);
    return;
  }

  sendJson(response, 404, { error: "NOT_FOUND" });
}

export function createPublicObservatoryServer(
  readModel: PublicObservatoryReadModel,
  outcomeReadModel?: PublicOutcomeReadModel,
): Server {
  return createServer((request, response) => {
    void handleRequest(request, response, readModel, outcomeReadModel).catch(error => {
      sendJson(response, 500, {
        error: "INTERNAL_ERROR",
        message: error instanceof Error ? error.message : "Unexpected error",
      });
    });
  });
}

export async function listenPublicObservatory(
  readModel: PublicObservatoryReadModel,
  port = 0,
  host = "127.0.0.1",
  outcomeReadModel?: PublicOutcomeReadModel,
): Promise<{ server: Server; address: AddressInfo }> {
  const server = createPublicObservatoryServer(readModel, outcomeReadModel);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Unable to resolve observatory server address");
  }
  return { server, address };
}
