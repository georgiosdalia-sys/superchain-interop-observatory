export interface RpcNetworkConfig {
  name: string;
  chainId: string;
  rpcUrl: string;
}

export interface RpcNetworkObservation {
  name: string;
  expectedChainId: string;
  observedChainId: string | null;
  latestBlock: string | null;
  observedAt: string;
  status: "AVAILABLE" | "CHAIN_ID_MISMATCH" | "UNAVAILABLE";
  error?: string;
}

const DEFAULT_NETWORKS: RpcNetworkConfig[] = [
  { name: "OP Mainnet", chainId: "10", rpcUrl: "https://mainnet.optimism.io" },
  { name: "Base", chainId: "8453", rpcUrl: "https://mainnet.base.org" },
];

function parseNetworks(): RpcNetworkConfig[] {
  const configured = process.env.SIO_RPC_ENDPOINTS_JSON;
  if (!configured) return DEFAULT_NETWORKS;
  const parsed: unknown = JSON.parse(configured);
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 20) {
    throw new Error("SIO_RPC_ENDPOINTS_JSON must be a non-empty array of at most 20 network entries");
  }
  return parsed.map((item, index) => {
    if (typeof item !== "object" || item === null) throw new Error(`Invalid RPC network at index ${index}`);
    const value = item as Record<string, unknown>;
    if (typeof value.name !== "string" || !value.name.trim() ||
        typeof value.chainId !== "string" || !/^\d+$/.test(value.chainId) ||
        typeof value.rpcUrl !== "string") {
      throw new Error(`RPC network ${index} requires name, numeric chainId, and rpcUrl`);
    }
    const url = new URL(value.rpcUrl);
    if (url.protocol !== "https:") throw new Error("RPC endpoints must use HTTPS");
    return { name: value.name, chainId: value.chainId, rpcUrl: url.toString() };
  });
}

async function rpcCall(rpcUrl: string, method: string): Promise<string> {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
  const payload: unknown = await response.json();
  if (typeof payload !== "object" || payload === null) throw new Error("Malformed JSON-RPC response");
  const result = payload as Record<string, unknown>;
  if (result.error || typeof result.result !== "string" || !/^0x[0-9a-f]+$/i.test(result.result)) {
    throw new Error("Invalid JSON-RPC result");
  }
  return result.result;
}

/** Read-only live network observations. These are endpoint observations, not finality proofs. */
export async function collectRpcNetworkStatus(): Promise<RpcNetworkObservation[]> {
  const networks = parseNetworks();
  return Promise.all(networks.map(async network => {
    const observedAt = new Date().toISOString();
    try {
      const [chainHex, blockHex] = await Promise.all([
        rpcCall(network.rpcUrl, "eth_chainId"),
        rpcCall(network.rpcUrl, "eth_blockNumber"),
      ]);
      const observedChainId = BigInt(chainHex).toString();
      const latestBlock = BigInt(blockHex).toString();
      return {
        name: network.name,
        expectedChainId: network.chainId,
        observedChainId,
        latestBlock,
        observedAt,
        status: observedChainId === network.chainId ? "AVAILABLE" as const : "CHAIN_ID_MISMATCH" as const,
      };
    } catch (error) {
      return {
        name: network.name,
        expectedChainId: network.chainId,
        observedChainId: null,
        latestBlock: null,
        observedAt,
        status: "UNAVAILABLE" as const,
        error: error instanceof Error ? error.message : "RPC request failed",
      };
    }
  }));
}
