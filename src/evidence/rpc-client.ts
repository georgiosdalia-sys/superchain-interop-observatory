export interface RpcObservation<T> {
  value: T;
  endpoint: string;
  observedAt: string;
}

export interface RpcBlock {
  number: `0x${string}`;
  hash: `0x${string}`;
  parentHash: `0x${string}`;
  timestamp: `0x${string}`;
}

export interface RpcLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber: `0x${string}`;
  blockHash: string;
  transactionHash: string;
  logIndex: `0x${string}`;
}

export class RpcClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RpcClientError";
  }
}

export class ReadOnlyRpcClient {
  private id = 0;
  private readonly endpoint: string;

  constructor(
    private readonly url: string,
    private readonly timeoutMs = 10000,
  ) {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new RpcClientError("Only HTTP(S) endpoints are supported");
    }
    this.endpoint = parsed.host + parsed.pathname;
  }

  private async request<T>(method: string, params: unknown[]): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: ++this.id,
          method,
          params,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new RpcClientError(`HTTP error: ${response.status}`);
      }

      const body: unknown = await response.json();
      if (!body || typeof body !== "object") {
        throw new RpcClientError("Invalid RPC response");
      }

      const result = body as {
        result?: T;
        error?: { message?: string };
      };

      if (result.error) {
        throw new RpcClientError(result.error.message ?? "RPC error");
      }
      if (!("result" in result)) {
        throw new RpcClientError("Missing RPC result");
      }

      return result.result as T;
    } catch (error) {
      if (error instanceof RpcClientError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new RpcClientError("RPC request timed out");
      }
      throw new RpcClientError("RPC network request failed");
    } finally {
      clearTimeout(timer);
    }
  }

  private observe<T>(value: T): RpcObservation<T> {
    return {
      value,
      endpoint: this.endpoint,
      observedAt: new Date().toISOString(),
    };
  }

  async getChainId(): Promise<RpcObservation<string>> {
    return this.observe(await this.request<string>("eth_chainId", []));
  }

  async getBlock(
    block: string | number,
  ): Promise<RpcObservation<RpcBlock | null>> {
    const tag = typeof block === "number"
      ? `0x${block.toString(16)}`
      : block;
    return this.observe(
      await this.request<RpcBlock | null>(
        "eth_getBlockByNumber",
        [tag, false],
      ),
    );
  }

  async getLogs(filter: {
    fromBlock: string;
    toBlock: string;
    address?: string;
    topics?: (string | null)[];
  }): Promise<RpcObservation<RpcLog[]>> {
    return this.observe(
      await this.request<RpcLog[]>("eth_getLogs", [filter]),
    );
  }
}
