// Sends one contract call signed in the user's own wallet: simulate, sign,
// send, wait. Every call the app makes for a person goes through here, so
// the same failures always read the same way.
import {
  BASE_FEE,
  Contract,
  type rpc,
  scValToNative,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import { type WalletAdapter, WalletError } from "@/lib/wallet/types";

export type ChainErrorKind =
  | "declined"
  | "contract"
  | "no_account"
  | "failed"
  | "timeout"
  | "network";

export class ChainError extends Error {
  override name = "ChainError";
  constructor(
    readonly kind: ChainErrorKind,
    message: string,
  ) {
    super(message);
  }
}

/** The contract error number in a host error, e.g. `Error(Contract, #8)`. */
export function contractErrorCode(message: string): number | null {
  const code = /Error\(Contract, #(\d+)\)/.exec(message)?.[1];
  return code ? Number(code) : null;
}

export type SendStep = "prepare" | "sign" | "submit" | "confirm";

export interface SendDeps {
  server: Pick<
    rpc.Server,
    "getAccount" | "prepareTransaction" | "sendTransaction" | "pollTransaction"
  >;
  wallet: Pick<WalletAdapter, "signTransaction">;
  networkPassphrase: string;
  onStep?: (step: SendStep) => void;
  pollAttempts?: number;
}

export interface ContractCall {
  source: string;
  contractId: string;
  method: string;
  args: xdr.ScVal[];
  /** Turns a contract error code into words for this call. */
  explain(code: number | null): string;
}

/** Returns the call's result as native JavaScript, and the transaction hash. */
export function sendWithWallet(
  call: ContractCall,
  deps: SendDeps,
): Promise<{ value: unknown; hash: string }> {
  return sendOperation(
    {
      source: call.source,
      operation: new Contract(call.contractId).call(call.method, ...call.args),
      contract: true,
      explain: call.explain,
    },
    deps,
  );
}

export interface OperationCall {
  source: string;
  operation: xdr.Operation;
  /** A contract call is simulated first; a classic operation is sent as built. */
  contract: boolean;
  explain(code: number | null): string;
}

/** Sends any one operation signed in the user's wallet. */
export async function sendOperation(
  call: OperationCall,
  deps: SendDeps,
): Promise<{ value: unknown; hash: string }> {
  deps.onStep?.("prepare");
  let account: Awaited<ReturnType<typeof deps.server.getAccount>>;
  try {
    account = await deps.server.getAccount(call.source);
  } catch {
    throw new ChainError(
      "no_account",
      "This wallet account does not exist on the network yet. Fund it with XLM first.",
    );
  }
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: deps.networkPassphrase,
  })
    .addOperation(call.operation)
    // Long enough for a person to read the wallet prompt.
    .setTimeout(300)
    .build();

  let prepared: Transaction = tx;
  try {
    if (call.contract) prepared = (await deps.server.prepareTransaction(tx)) as Transaction;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/Error\(Contract/.test(message))
      throw new ChainError("contract", call.explain(contractErrorCode(message)));
    throw new ChainError("network", "Could not reach the Stellar network. Try again.");
  }

  deps.onStep?.("sign");
  let signed: string;
  try {
    signed = await deps.wallet.signTransaction(prepared.toXDR(), {
      networkPassphrase: deps.networkPassphrase,
      address: call.source,
    });
  } catch (error) {
    const declined = error instanceof WalletError && error.declined;
    throw new ChainError(
      declined ? "declined" : "failed",
      error instanceof Error ? error.message : "The wallet failed.",
    );
  }

  deps.onStep?.("submit");
  const sent = await deps.server.sendTransaction(
    TransactionBuilder.fromXDR(signed, deps.networkPassphrase),
  );
  if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") {
    throw new ChainError("failed", "The network did not accept the transaction. Nothing changed.");
  }

  deps.onStep?.("confirm");
  const final = await deps.server.pollTransaction(sent.hash, { attempts: deps.pollAttempts ?? 30 });
  if (final.status === "NOT_FOUND") {
    throw new ChainError(
      "timeout",
      `Still waiting for transaction ${sent.hash}. Check again in a minute.`,
    );
  }
  if (final.status !== "SUCCESS") {
    throw new ChainError("failed", "The transaction failed on the network. Nothing changed.");
  }
  return { value: final.returnValue ? scValToNative(final.returnValue) : null, hash: sent.hash };
}
