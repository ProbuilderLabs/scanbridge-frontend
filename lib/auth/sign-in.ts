import type { Session } from "@/lib/api/schemas";
import type { WalletAdapter } from "@/lib/wallet";
import { type ChallengeInfo, inspectChallenge } from "./challenge";

export type SignInStep =
  | { step: "connect" }
  | { step: "sign"; account: string; challenge: ChallengeInfo }
  | { step: "verify"; account: string };

export interface SignInDeps {
  challenge(account: string): Promise<{ transaction: string; network_passphrase: string }>;
  signIn(transaction: string): Promise<Session>;
  networkPassphrase: string;
  serverAccount?: string | undefined;
  onStep?(step: SignInStep): void;
}

/**
 * SEP-10 sign in: get the account from the wallet, fetch a challenge, check it
 * cannot move funds, have the wallet sign it, trade it for a session.
 */
export async function signInWithWallet(wallet: WalletAdapter, deps: SignInDeps): Promise<Session> {
  deps.onStep?.({ step: "connect" });
  const account = await wallet.connect();

  const { transaction, network_passphrase } = await deps.challenge(account);
  if (network_passphrase !== deps.networkPassphrase) {
    throw new Error("ScanBridge is on a different network than this app expects.");
  }
  const challenge = inspectChallenge(transaction, {
    networkPassphrase: deps.networkPassphrase,
    account,
    serverAccount: deps.serverAccount,
  });
  deps.onStep?.({ step: "sign", account, challenge });

  const signed = await wallet.signTransaction(transaction, {
    networkPassphrase: deps.networkPassphrase,
    address: account,
  });
  deps.onStep?.({ step: "verify", account });
  return deps.signIn(signed);
}
