import { albedoAdapter } from "./albedo";
import { freighterAdapter } from "./freighter";
import type { WalletAdapter, WalletId } from "./types";

export const WALLETS: readonly WalletAdapter[] = [freighterAdapter, albedoAdapter];

export function walletById(id: WalletId): WalletAdapter {
  const wallet = WALLETS.find((w) => w.id === id);
  if (!wallet) throw new Error(`unknown wallet ${id}`);
  return wallet;
}

export * from "./types";
