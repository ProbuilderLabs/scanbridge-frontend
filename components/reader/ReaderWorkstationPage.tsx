"use client";

import { useMemo } from "react";
import type { Me, Session } from "@/lib/api/schemas";
import { submitReport } from "@/lib/chain/reader";
import { rpcServer } from "@/lib/chain/server";
import { network } from "@/lib/network";
import { walletById } from "@/lib/wallet";
import { lastWallet } from "@/lib/wallet/last-used";
import { Workstation, type WorkstationActions } from "./Workstation";

export function ReaderWorkstationPage({
  caseId,
  session,
  me,
}: {
  caseId: string;
  session: Session;
  me: Me;
}) {
  const actions = useMemo<WorkstationActions | null>(() => {
    const cases = network.casesContractId;
    if (!cases) return null;
    const deps = {
      server: rpcServer(),
      wallet: walletById(lastWallet() ?? "freighter"),
      networkPassphrase: network.passphrase,
      contractId: cases,
    };
    return {
      submit: (id, hash, onStep) => submitReport(session.account, id, hash, { ...deps, onStep }),
    };
  }, [session.account]);

  if (!actions) {
    return (
      <p className="max-w-xl text-slate-300">
        No cases contract is set for the {network.name} network. Set NEXT_PUBLIC_CASES_CONTRACT_ID
        and reload.
      </p>
    );
  }
  return <Workstation caseId={caseId} session={session} me={me} actions={actions} />;
}
