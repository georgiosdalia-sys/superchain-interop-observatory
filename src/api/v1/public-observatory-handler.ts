import {
  PublicObservatoryReadModel,
  type ResiliencePassport,
} from "./resilience-passport.js";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=30",
  "x-content-type-options": "nosniff",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS,
  });
}

/**
 * Fetch-compatible, GET-only HTTP adapter for the v1 public read model.
 * A deployment adapter may mount this handler in a Node or edge runtime.
 */
export function createPublicObservatoryHandler(
  readModel: PublicObservatoryReadModel,
): (request: Request) => Promise<Response> {
  return async request => {
    if (request.method !== "GET") {
      return jsonResponse({ error: "METHOD_NOT_ALLOWED" }, 405);
    }

    const url = new URL(request.url);
    const collectionPath = "/api/v1/resilience-passports";
    if (url.pathname === collectionPath) {
      try {
        const chainId = url.searchParams.get("chainId") ?? undefined;
        const limitParam = url.searchParams.get("limit");
        const offsetParam = url.searchParams.get("offset");
        const result = readModel.listPassports({
          ...(chainId ? { chainId } : {}),
          ...(limitParam !== null ? { limit: Number(limitParam) } : {}),
          ...(offsetParam !== null ? { offset: Number(offsetParam) } : {}),
        });
        return jsonResponse(result);
      } catch (error) {
        return jsonResponse({
          error: "INVALID_QUERY",
          message: error instanceof Error ? error.message : "Invalid query",
        }, 400);
      }
    }

    const detailPrefix = collectionPath + "/";
    if (url.pathname.startsWith(detailPrefix)) {
      const encodedId = url.pathname.slice(detailPrefix.length);
      let passportId: string;
      try {
        passportId = decodeURIComponent(encodedId);
      } catch {
        return jsonResponse({ error: "INVALID_PASSPORT_ID" }, 400);
      }
      const passport: ResiliencePassport | undefined = readModel.getPassport(passportId);
      return passport
        ? jsonResponse(passport)
        : jsonResponse({ error: "PASSPORT_NOT_FOUND" }, 404);
    }

    return jsonResponse({ error: "NOT_FOUND" }, 404);
  };
}
