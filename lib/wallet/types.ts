export type WalletId = "freighter" | "albedo";

export interface WalletAdapter {
  id: WalletId;
  name: string;
  /** Shown under the name, e.g. "Browser extension". */
  kind: string;
  /** Where to get it, for when it is not installed. */
  installUrl?: string;
  isAvailable(): Promise<boolean>;
  /** Asks the wallet for the account, prompting the user if needed. */
  connect(): Promise<string>;
  signTransaction(
    xdr: string,
    opts: { networkPassphrase: string; address: string },
  ): Promise<string>;
}

/** Something went wrong inside the wallet; `declined` when the user said no. */
export class WalletError extends Error {
  override name = "WalletError";
  readonly declined: boolean;

  constructor(message: string, declined = false) {
    super(message);
    this.declined = declined;
  }
}

const DECLINED = /declin|reject|denied|cancel/i;

export function walletError(error: unknown, fallback: string): WalletError {
  if (error instanceof WalletError) return error;
  const message =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : fallback;
  return new WalletError(
    DECLINED.test(message) ? "You declined the request in your wallet." : message || fallback,
    DECLINED.test(message),
  );
}
