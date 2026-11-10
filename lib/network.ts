import { publicEnv } from "@/lib/env";

const NETWORKS = {
  local: {
    passphrase: "Standalone Network ; February 2017",
    rpcUrl: "http://localhost:8000/soroban/rpc",
    casesContractId: undefined,
  },
  testnet: {
    passphrase: "Test SDF Network ; September 2015",
    rpcUrl: "https://soroban-testnet.stellar.org",
    // From scanbridge-contracts deployments/testnet.json.
    casesContractId: "CCGMK2WTKCU5NJB4X4UU6XI2KYLOTNDJCPKIXPDJV6GEQGOJJFBU5DSE",
  },
} as const;

const chosen = NETWORKS[publicEnv.NEXT_PUBLIC_STELLAR_NETWORK];

export const network = {
  name: publicEnv.NEXT_PUBLIC_STELLAR_NETWORK,
  passphrase: chosen.passphrase,
  rpcUrl: publicEnv.NEXT_PUBLIC_RPC_URL ?? chosen.rpcUrl,
  /** Undefined on a local network until NEXT_PUBLIC_CASES_CONTRACT_ID is set. */
  casesContractId: publicEnv.NEXT_PUBLIC_CASES_CONTRACT_ID ?? chosen.casesContractId,
};
