import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_API_URL: z.url().default("http://localhost:8787"),
  NEXT_PUBLIC_STELLAR_NETWORK: z.enum(["local", "testnet"]).default("testnet"),
  /** Stellar RPC; defaults to the public testnet endpoint for the testnet network. */
  NEXT_PUBLIC_RPC_URL: z.url().optional(),
  /** The cases contract; defaults to the testnet deployment. */
  NEXT_PUBLIC_CASES_CONTRACT_ID: z
    .string()
    .regex(/^C[A-Z2-7]{55}$/)
    .optional(),
  /** The registry contract; defaults to the testnet deployment. */
  NEXT_PUBLIC_REGISTRY_CONTRACT_ID: z
    .string()
    .regex(/^C[A-Z2-7]{55}$/)
    .optional(),
  /** The USDC token contract; defaults to Circle's testnet USDC. */
  NEXT_PUBLIC_TOKEN_CONTRACT_ID: z
    .string()
    .regex(/^C[A-Z2-7]{55}$/)
    .optional(),
  /** The API's challenge signing key (G...). When set, challenges from any other key are refused. */
  NEXT_PUBLIC_AUTH_SIGNING_KEY: z
    .string()
    .regex(/^G[A-Z2-7]{55}$/)
    .optional(),
});

export type PublicEnv = z.infer<typeof schema>;

export function parsePublicEnv(env: Record<string, string | undefined>): PublicEnv {
  return schema.parse(env);
}

// Next inlines NEXT_PUBLIC_ variables at build time only when referenced by name.
export const publicEnv = parsePublicEnv({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_STELLAR_NETWORK: process.env.NEXT_PUBLIC_STELLAR_NETWORK,
  NEXT_PUBLIC_AUTH_SIGNING_KEY: process.env.NEXT_PUBLIC_AUTH_SIGNING_KEY || undefined,
  NEXT_PUBLIC_RPC_URL: process.env.NEXT_PUBLIC_RPC_URL || undefined,
  NEXT_PUBLIC_CASES_CONTRACT_ID: process.env.NEXT_PUBLIC_CASES_CONTRACT_ID || undefined,
  NEXT_PUBLIC_REGISTRY_CONTRACT_ID: process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID || undefined,
  NEXT_PUBLIC_TOKEN_CONTRACT_ID: process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ID || undefined,
});
