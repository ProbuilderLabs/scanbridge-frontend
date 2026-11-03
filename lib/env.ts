import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_API_URL: z.url().default("http://localhost:8787"),
  NEXT_PUBLIC_STELLAR_NETWORK: z.enum(["local", "testnet"]).default("testnet"),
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
});
