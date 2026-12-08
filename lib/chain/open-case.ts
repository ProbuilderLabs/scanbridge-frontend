// The facility opens and funds a case itself: the contract moves the price
// from the facility's wallet into escrow, so only the facility can sign it.
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type { Urgency } from "@/lib/domain";
import {
  ChainError,
  contractErrorCode,
  type SendDeps,
  type SendStep,
  sendWithWallet,
} from "./send";

export { ChainError } from "./send";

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
  const code = contractErrorCode(message);
  return (code !== null && OPEN_CASE_ERRORS[code]) || "The contract refused to open the case.";
}

export type OpenCaseStep = SendStep;

export interface OpenCaseDeps extends SendDeps {
  contractId: string;
}

/** Opens and funds the case in the facility's wallet. Returns the new case id. */
export async function openCase(
  input: OpenCaseInput,
  deps: OpenCaseDeps,
): Promise<{ caseId: string; hash: string }> {
  const { value, hash } = await sendWithWallet(
    {
      source: input.facility,
      contractId: deps.contractId,
      method: "open_case",
      args: openCaseArgs(input),
      explain: (code) =>
        (code !== null && OPEN_CASE_ERRORS[code]) || "The contract refused to open the case.",
    },
    deps,
  );
  if (value === null || value === undefined)
    throw new ChainError("failed", "The contract returned no case id.");
  return { caseId: String(value), hash };
}
