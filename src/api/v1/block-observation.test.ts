import { afterEach, describe, expect, it, vi } from "vitest";
import { observeConfiguredBlock, validateBlockTag } from "./block-observation.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("configured multi-RPC block observation", () => {
  it("validates bounded block tags", () => {
    expect(validateBlockTag("latest")).toBe("latest");
    expect(validateBlockTag("safe")).toBe("safe");
    expect(validateBlockTag("0x10")).toBe("0x10");
    expect(validateBlockTag("16")).toBe("16");
    expect(() => validateBlockTag("https://attacker.example")).toThrow("block must be");
    expect(() => validateBlockTag("9".repeat(21))).toThrow("block must be");
  });

  it("returns an explicit unconfigured state rather than inventing observations", async () => {
    await expect(observeConfiguredBlock("10", "latest", undefined)).resolves.toEqual({
      status: "NOT_CONFIGURED",
    });
  });

  it("collects block observations from every configured endpoint and preserves agreement", async () => {
    const observedBlock = {
      number: "0x10",
      hash: "0x" + "a".repeat(64),
      parentHash: "0x" + "b".repeat(64),
      timestamp: "0x100",
    };
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body)) as { method: string };
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: request.method === "eth_chainId" ? "0xa" : observedBlock,
      }), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const config = JSON.stringify([{
      chainId: "10",
      configurationVersion: "public-rpc-v1",
      endpoints: [
        { id: "provider-a", url: "https://rpc-a.example.test" },
        { id: "provider-b", url: "https://rpc-b.example.test" },
      ],
    }]);

    const result = await observeConfiguredBlock("0xa", "16", config);
    expect(result.status).toBe("OBSERVED");
    if (result.status !== "OBSERVED") throw new Error("Expected observations");
    expect(result.observation.status).toBe("AGREEMENT");
    expect(result.observation.observations).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("does not silently select a chain that is absent from configuration", async () => {
    const config = JSON.stringify([{
      chainId: "10",
      configurationVersion: "v1",
      endpoints: [{ id: "provider-a", url: "https://rpc-a.example.test" }],
    }]);
    await expect(observeConfiguredBlock("8453", "latest", config)).resolves.toEqual({
      status: "CHAIN_NOT_CONFIGURED",
      configuredChainIds: ["10"],
    });
  });
});
