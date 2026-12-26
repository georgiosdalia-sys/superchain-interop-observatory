import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const consumerPath = resolve(
  process.cwd(),
  "fixtures/external-consumer/consume-evidence-bundle.mjs",
);
const fixturePath = resolve(
  process.cwd(),
  "fixtures/evidence-bundles/v1-minimal.json",
);

describe("independent Evidence Bundle consumer conformance", () => {
  it("consumes the v1 fixture without importing the SIO implementation", () => {
    const output = execFileSync(process.execPath, [consumerPath, fixturePath], {
      encoding: "utf8",
    });
    const result = JSON.parse(output) as {
      consumer: string;
      schemaVersion: string;
      blockCount: number;
      observationCount: number;
    };
    expect(result.consumer).toBe("independent-reference-consumer");
    expect(result.schemaVersion).toBe("1.0.0");
    expect(result.blockCount).toBe(1);
    expect(result.observationCount).toBe(1);
  });

  it("rejects an unsupported schema version", () => {
    const { writeFileSync, mkdtempSync, rmSync } = require("node:fs") as typeof import("node:fs");
    const { tmpdir } = require("node:os") as typeof import("node:os");
    const directory = mkdtempSync(resolve(tmpdir(), "sio-bundle-"));
    const filename = resolve(directory, "unsupported.json");
    try {
      writeFileSync(filename, JSON.stringify({
        bundleType: "SIO_EVIDENCE_BUNDLE",
        schemaVersion: "9.0.0",
      }));
      expect(() => execFileSync(process.execPath, [consumerPath, filename], {
        encoding: "utf8",
        stdio: "pipe",
      })).toThrow();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
