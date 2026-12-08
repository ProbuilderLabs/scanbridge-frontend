// Calls a reader signs in their own wallet: claiming an offered case,
// putting the report hash onchain and saying whether they take new cases.
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { type SendDeps, sendWithWallet } from "./send";

const CLAIM_ERRORS: Record<number, string> = {
  7: "This case no longer exists.",
  8: "Another reader claimed this case first.",
  9: "The claim window has closed.",
  10: "Your record does not cover this case: check your license, modalities and that you are marked available.",
  11: "This offer went to other readers. Wait for your own offers.",
  12: "You cannot read a case your own facility opened.",
};

export function explainClaimError(code: number | null): string {
  return (code !== null && CLAIM_ERRORS[code]) || "The contract refused the claim.";
}

export function claimArgs(reader: string, caseId: string): xdr.ScVal[] {
  if (!/^\d{1,19}$/.test(caseId)) throw new Error("not a case id");
  return [
    nativeToScVal(reader, { type: "address" }),
    nativeToScVal(BigInt(caseId), { type: "u64" }),
  ];
}

/** Claims an offered case; the report deadline starts on success. */
export async function claimCase(
  reader: string,
  caseId: string,
  deps: SendDeps & { contractId: string },
) {
  const { hash } = await sendWithWallet(
    {
      source: reader,
      contractId: deps.contractId,
      method: "claim",
      args: claimArgs(reader, caseId),
      explain: explainClaimError,
    },
    deps,
  );
  return { hash };
}

/** Turns new offers on or off. The router only offers cases to available readers. */
export async function setAvailability(
  reader: string,
  available: boolean,
  deps: SendDeps & { contractId: string },
) {
  const { hash } = await sendWithWallet(
    {
      source: reader,
      contractId: deps.contractId,
      method: "set_availability",
      args: [nativeToScVal(reader, { type: "address" }), xdr.ScVal.scvBool(available)],
      explain: (code) =>
        code === 3
          ? "This account is not registered as a reader."
          : "The registry refused the change.",
    },
    deps,
  );
  return { hash };
}

const REPORT_ERRORS: Record<number, string> = {
  7: "This case no longer exists.",
  8: "This case is no longer waiting for a report. It may already have one.",
  9: "The report deadline has passed. The facility can now take a refund.",
};

export function explainReportError(code: number | null): string {
  return (code !== null && REPORT_ERRORS[code]) || "The contract refused the report.";
}

export function submitReportArgs(caseId: string, reportHash: string): xdr.ScVal[] {
  if (!/^\d{1,19}$/.test(caseId)) throw new Error("not a case id");
  if (!/^[0-9a-f]{64}$/.test(reportHash)) throw new Error("report hash must be 64 hex characters");
  return [
    nativeToScVal(BigInt(caseId), { type: "u64" }),
    xdr.ScVal.scvBytes(Buffer.from(reportHash, "hex")),
  ];
}

/**
 * Puts the report's hash onchain. The contract checks the signer is the
 * case's reader and starts the facility's review window.
 */
export async function submitReport(
  reader: string,
  caseId: string,
  reportHash: string,
  deps: SendDeps & { contractId: string },
) {
  const { hash } = await sendWithWallet(
    {
      source: reader,
      contractId: deps.contractId,
      method: "submit_report",
      args: submitReportArgs(caseId, reportHash),
      explain: explainReportError,
    },
    deps,
  );
  return { hash };
}
