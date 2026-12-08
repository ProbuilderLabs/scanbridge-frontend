// The facility opens and funds a case itself: the contract moves the price
// from the facility's wallet into escrow, so only the facility can sign it.
import {
  BASE_FEE,
  Contract,
  nativeToScVal,
  type rpc,
  scValToNative,
  type Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import type { Urgency } from "@/lib/domain";
import { type WalletAdapter, WalletError } from "@/lib/wallet/types";

export interface OpenCaseInput {
  facility: string;
  modality: number;
  /** The facility's country code, e.g. NG. */
  jurisdiction: string;
  urgency: Urgency;
  price: bigint;
  /** The study hash from the upload, 64 hex characters. */
  studyHash: string;
  claimWindow: number;
  reportWindow: number;
}

export function openCaseArgs(input: OpenCaseInput): xdr.ScVal[] {
  if (!/^[0-9a-f]{64}$/.test(input.studyHash))
    throw new Error("study hash must be 64 hex characters");
  return [
    nativeToScVal(input.facility, { type: "address" }),
    nativeToScVal(input.modality, { type: "u32" }),
    nativeToScVal(input.jurisdiction, { type: "symbol" }),
    // A unit enum variant is a vector holding its name.
    xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(input.urgency)]),
    nativeToScVal(input.price, { type: "i128" }),
    xdr.ScVal.scvBytes(Buffer.from(input.studyHash, "hex")),
    nativeToScVal(BigInt(input.claimWindow), { type: "u64" }),
    nativeToScVal(BigInt(input.reportWindow), { type: "u64" }),
  ];
}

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

// Codes open_case can hit: its own checks, then the USDC token's transfer.
const OPEN_CASE_ERRORS: Record<number, string> = {
  3: "The price is below the network minimum of 1 USDC.",
  4: "The claim or report window is outside what the contract allows.",
  5: "This account is not an active facility on the registry yet.",
  6: "Pick exactly one kind of study.",
  10: "Your wallet does not hold enough USDC for this price.",
  13: "Your wallet has no USDC trustline. Add USDC to the wallet first.",
};

export function explainOpenCaseError(message: string): string {
  const code = /Error\(Contract, #(\d+)\)/.exec(message)?.[1];
  return (code && OPEN_CASE_ERRORS[Number(code)]) ?? "The contract refused to open the case.";
}

export type OpenCaseStep = "prepare" | "sign" | "submit" | "confirm";

export interface OpenCaseDeps {
  server: Pick<
    rpc.Server,
    "getAccount" | "prepareTransaction" | "sendTransaction" | "pollTransaction"
  >;
  wallet: Pick<WalletAdapter, "signTransaction">;
  networkPassphrase: string;
  contractId: string;
  onStep?: (step: OpenCaseStep) => void;
  pollAttempts?: number;
}

/** Builds, simulates, has the wallet sign, sends and waits. Returns the new case id. */
export async function openCase(
  input: OpenCaseInput,
  deps: OpenCaseDeps,
): Promise<{ caseId: string; hash: string }> {
  deps.onStep?.("prepare");
  let account: Awaited<ReturnType<typeof deps.server.getAccount>>;
  try {
    account = await deps.server.getAccount(input.facility);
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
    .addOperation(new Contract(deps.contractId).call("open_case", ...openCaseArgs(input)))
    // Long enough for a person to read the wallet prompt.
    .setTimeout(300)
    .build();

  let prepared: Transaction;
  try {
    prepared = (await deps.server.prepareTransaction(tx)) as Transaction;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/Error\(Contract/.test(message))
      throw new ChainError("contract", explainOpenCaseError(message));
    throw new ChainError("network", "Could not reach the Stellar network. Try again.");
  }

  deps.onStep?.("sign");
  let signed: string;
  try {
    signed = await deps.wallet.signTransaction(prepared.toXDR(), {
      networkPassphrase: deps.networkPassphrase,
      address: input.facility,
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
    throw new ChainError(
      "failed",
      "The network did not accept the transaction. Nothing was charged.",
    );
  }

  deps.onStep?.("confirm");
  const final = await deps.server.pollTransaction(sent.hash, { attempts: deps.pollAttempts ?? 30 });
  if (final.status === "NOT_FOUND") {
    throw new ChainError(
      "timeout",
      `Still waiting for transaction ${sent.hash}. Check your cases in a minute.`,
    );
  }
  if (final.status !== "SUCCESS" || !final.returnValue) {
    throw new ChainError("failed", "The transaction failed on the network. Nothing was charged.");
  }
  return { caseId: String(scValToNative(final.returnValue)), hash: sent.hash };
}
