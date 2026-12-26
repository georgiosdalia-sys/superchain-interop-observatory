import type { ResiliencePassport } from "../api/v1/resilience-passport.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Renders a minimal accessible, static Observatory index. It includes no
 * client-side script, external assets, arbitrary score, or safety badge.
 */
export function renderPublicObservatoryPage(
  passports: readonly ResiliencePassport[],
): string {
  const ordered = [...passports].sort((a, b) =>
    b.issuedAt.localeCompare(a.issuedAt) ||
    a.passportId.localeCompare(b.passportId),
  );
  const counts = {
    exposure: ordered.filter(item => item.assessment === "EXPOSURE_IDENTIFIED").length,
    incomplete: ordered.filter(item => item.assessment === "INCOMPLETE").length,
    noObservedExposure: ordered.filter(item => item.assessment === "NO_EXPOSURE_OBSERVED").length,
  };

  const cards = ordered.map(passport => {
    const id = escapeHtml(passport.passportId);
    const description = escapeHtml(passport.scenario.description);
    const chains = escapeHtml(passport.subject.chainIds.join(", "));
    const assessment = escapeHtml(passport.assessment);
    const completeness = escapeHtml(passport.evidenceCompleteness);
    const link = "/api/v1/resilience-passports/" + encodeURIComponent(passport.passportId);
    return [
      "<article>",
      "<h2>" + id + "</h2>",
      "<p>" + description + "</p>",
      "<dl>",
      "<dt>Chains</dt><dd>" + chains + "</dd>",
      "<dt>Assessment</dt><dd>" + assessment + "</dd>",
      "<dt>Evidence completeness</dt><dd>" + completeness + "</dd>",
      "<dt>Impacted blocks</dt><dd>" + passport.dependencyExposure.impactedBlockCount + "</dd>",
      "</dl>",
      '<p><a href="' + escapeHtml(link) + '">Read passport data</a></p>',
      "</article>",
    ].join("");
  }).join("\n");

  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;">',
    "<title>Superchain Interop Observatory</title>",
    "</head>",
    "<body>",
    "<header>",
    "<h1>Superchain Interop Observatory</h1>",
    "<p>Evidence-backed, read-only views of Superchain dependency exposure.</p>",
    "</header>",
    "<main>",
    "<section aria-labelledby=\"summary-heading\">",
    '<h2 id="summary-heading">Published Resilience Passports</h2>',
    "<ul>",
    "<li>Exposure identified: " + counts.exposure + "</li>",
    "<li>Incomplete evidence: " + counts.incomplete + "</li>",
    "<li>No exposure observed in supplied graph: " + counts.noObservedExposure + "</li>",
    "</ul>",
    "</section>",
    "<section aria-label=\"Resilience Passports\">",
    cards || "<p>No passports have been published.</p>",
    "</section>",
    "</main>",
    "<footer>",
    "<p>These reports are observations and conditional analyses, not proof of protocol validity, canonicality, safety, or finality. No numeric reliability score is provided.</p>",
    "</footer>",
    "</body>",
    "</html>",
  ].join("\n");
}
