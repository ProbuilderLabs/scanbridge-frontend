import type { WalletId } from "./types";

const KEY = "scanbridge.wallet";
const IDS: readonly WalletId[] = ["freighter", "albedo"];

/** Remembers the wallet the account signed in with, to sign transactions with it later. */
export function rememberWallet(id: WalletId, storage: Storage = localStorage) {
  storage.setItem(KEY, id);
}

export function lastWallet(storage: Storage = localStorage): WalletId | null {
  const id = storage.getItem(KEY);
  return IDS.includes(id as WalletId) ? (id as WalletId) : null;
}
