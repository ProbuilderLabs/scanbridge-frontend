// Before a wallet signs a sign in challenge, check it is what it claims to be:
// a SEP-10 challenge for this account that can never move funds. A compromised
// or spoofed API could otherwise ask the wallet to sign a real payment.
import { type Operation, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";

export class ChallengeError extends Error {
  override name = "ChallengeError";
}

export interface ChallengeInfo {
  /** The service the challenge is for, from its first operation. */
  homeDomain: string;
  expiresAt: Date;
  serverAccount: string;
}

export function inspectChallenge(
  xdr: string,
  opts: {
    networkPassphrase: string;
    account: string;
    serverAccount?: string | undefined;
    now?: Date;
  },
): ChallengeInfo {
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(xdr, opts.networkPassphrase);
    if (!(parsed instanceof Transaction)) throw new ChallengeError("not a plain transaction");
    tx = parsed;
  } catch (error) {
    if (error instanceof ChallengeError) throw error;
    throw new ChallengeError("The sign in request could not be read.");
  }

  // Sequence 0 can never be submitted, so signing it cannot spend anything.
  if (tx.sequence !== "0") throw new ChallengeError("The sign in request could be submitted.");
  if (opts.serverAccount && tx.source !== opts.serverAccount) {
    throw new ChallengeError("The sign in request did not come from ScanBridge.");
  }
  if (tx.operations.length === 0 || tx.operations.some((op) => op.type !== "manageData")) {
    throw new ChallengeError("The sign in request contains more than sign in data.");
  }
  const first = tx.operations[0] as Operation.ManageData;
  if (first.source !== opts.account) {
    throw new ChallengeError("The sign in request is for a different account.");
  }
  if (!first.name.endsWith(" auth")) throw new ChallengeError("Unexpected sign in request.");

  const max = Number(tx.timeBounds?.maxTime ?? 0);
  if (!max) throw new ChallengeError("The sign in request never expires.");
  const expiresAt = new Date(max * 1000);
  if (expiresAt <= (opts.now ?? new Date()))
    throw new ChallengeError("The sign in request expired.");

  return { homeDomain: first.name.slice(0, -" auth".length), expiresAt, serverAccount: tx.source };
}
