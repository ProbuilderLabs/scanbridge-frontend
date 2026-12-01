import { publicEnv } from "@/lib/env";

const NETWORKS = {
  local: {
    passphrase: "Standalone Network ; February 2017",
    rpcUrl: "http://localhost:8000/soroban/rpc",
    casesContractId: undefined,
    registryContractId: undefined,
    tokenContractId: undefined,
    usdcIssuer: undefined,
    explorer: undefined,
  },
  testnet: {
    passphrase: "Test SDF Network ; September 2015",
    rpcUrl: "https://soroban-testnet.stellar.org",
    // From scanbridge-contracts deployments/testnet.json.
    casesContractId: "CCGMK2WTKCU5NJB4X4UU6XI2KYLOTNDJCPKIXPDJV6GEQGOJJFBU5DSE",
    registryContractId: "CBGYJ4IZRCXSBH37LJGBG5SCCXYIUEZ2DSOG3YYSZNLOZIGSSEB5VXSW",
    // Circle's testnet USDC, the token the testnet cases contract escrows.
    tokenContractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    explorer: "https://stellar.expert/explorer/testnet",
  },
} as const;

const chosen = NETWORKS[publicEnv.NEXT_PUBLIC_STELLAR_NETWORK];

export const network = {
  name: publicEnv.NEXT_PUBLIC_STELLAR_NETWORK,
  passphrase: chosen.passphrase,
  rpcUrl: publicEnv.NEXT_PUBLIC_RPC_URL ?? chosen.rpcUrl,
  /** Undefined on a local network until NEXT_PUBLIC_CASES_CONTRACT_ID is set. */
  casesContractId: publicEnv.NEXT_PUBLIC_CASES_CONTRACT_ID ?? chosen.casesContractId,
  registryContractId: publicEnv.NEXT_PUBLIC_REGISTRY_CONTRACT_ID ?? chosen.registryContractId,
  tokenContractId: publicEnv.NEXT_PUBLIC_TOKEN_CONTRACT_ID ?? chosen.tokenContractId,
  /** Issuer of the USDC asset, for adding a trustline; none on a local network. */
  usdcIssuer: chosen.usdcIssuer as string | undefined,
  explorer: chosen.explorer as string | undefined,
};

/** A transaction on the network's explorer; null where there is none, as on a local network. */
export function explorerTxUrl(
  hash: string,
  explorer: string | null = network.explorer ?? null,
): string | null {
  return explorer && /^[0-9a-f]{64}$/.test(hash) ? `${explorer}/tx/${hash}` : null;
}
