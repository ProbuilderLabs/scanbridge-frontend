import { publicEnv } from "@/lib/env";

const PASSPHRASES = {
  local: "Standalone Network ; February 2017",
  testnet: "Test SDF Network ; September 2015",
} as const;

export const network = {
  name: publicEnv.NEXT_PUBLIC_STELLAR_NETWORK,
  passphrase: PASSPHRASES[publicEnv.NEXT_PUBLIC_STELLAR_NETWORK],
};
