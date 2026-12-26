import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { ReadOnlyRpcClient } from "./rpc-client.js";

const servers: Server[] = [];

async function startControlledRpc(hash: string): Promise<string> {
  const server = createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk.toString();
    const rpcRequest = JSON.parse(raw) as { id: number; method: string };
    const result = rpcRequest.method === "eth_getBlockByNumber"
      ? {
          number: "0x10",
          hash,
          parentHash: `0x${"b".repeat(64)}`,
          timestamp: "0x100",
        }
      : "0xa";
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      jsonrpc: "2.0",
      id: rpcRequest.id,
      result,
    }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  servers.push(server);
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server =>
    new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    }),
  ));
});

describe("controlled RPC-to-observation integration", () => {
  it("preserves conflicting block observations from two local JSON-RPC endpoints", async () => {
    const firstHash = `0x${"a".repeat(64)}`;
    const secondHash = `0x${"c".repeat(64)}`;
    const firstUrl = await startControlledRpc(firstHash);
    const secondUrl = await startControlledRpc(secondHash);

    const [first, second] = await Promise.all([
      new ReadOnlyRpcClient(firstUrl).getBlock(16),
      new ReadOnlyRpcClient(secondUrl).getBlock(16),
    ]);

    expect(first.value?.number).toBe("0x10");
    expect(second.value?.number).toBe("0x10");
    expect(first.value?.hash).toBe(firstHash);
    expect(second.value?.hash).toBe(secondHash);
    expect(first.endpoint).not.toBe(second.endpoint);
    expect(first.observedAt).toBeTruthy();
    expect(second.observedAt).toBeTruthy();
  });
});
