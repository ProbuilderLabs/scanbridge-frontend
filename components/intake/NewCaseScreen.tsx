"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import type { Me, Session } from "@/lib/api/schemas";
import { openCase } from "@/lib/chain/open-case";
import { rpcServer } from "@/lib/chain/server";
import { network } from "@/lib/network";
import { walletById } from "@/lib/wallet";
import { lastWallet } from "@/lib/wallet/last-used";
import { type NewCaseActions, NewCaseForm } from "./NewCaseForm";

export function NewCaseScreen({ session, me }: { session: Session; me: Me }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const wallet = useMemo(() => walletById(lastWallet() ?? "freighter"), []);
  const contractId = network.casesContractId;

  const actions = useMemo<NewCaseActions | null>(() => {
    if (!contractId || !me.facility) return null;
    const jurisdiction = me.facility.country;
    return {
      upload: (modality, files, brief) => api.uploadStudy(session.token, modality, files, brief),
      open: (input, onStep) =>
        openCase(
          { ...input, facility: session.account, jurisdiction },
          {
            server: rpcServer(),
            wallet,
            networkPassphrase: network.passphrase,
            contractId,
            onStep,
          },
        ),
      link: async (studyId, caseId) => {
        await api.linkStudy(session.token, studyId, caseId);
      },
      done: (caseId) => {
        queryClient.invalidateQueries({ queryKey: keys.allCases });
        queryClient.invalidateQueries({ queryKey: keys.facilitySummary(session.account) });
        router.push(`/facility/cases/${caseId}`);
      },
    };
  }, [me.facility, session, wallet, queryClient, router]);

  if (!actions) {
    return (
      <div className="max-w-xl text-slate-600">
        <h1 className="text-2xl font-bold text-slate-900">Cases cannot be opened here yet</h1>
        <p className="mt-2">
          No cases contract is set for the {network.name} network. Set NEXT_PUBLIC_CASES_CONTRACT_ID
          and reload.
        </p>
      </div>
    );
  }
  return <NewCaseForm actions={actions} walletName={wallet.name} />;
}
