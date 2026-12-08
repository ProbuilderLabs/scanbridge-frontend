"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import type { Me, Session } from "@/lib/api/schemas";
import { cancelUpload } from "@/lib/api/uploads";
import { openCase } from "@/lib/chain/open-case";
import { rpcServer } from "@/lib/chain/server";
import { useI18n } from "@/lib/i18n";
import { type PendingCase, pendingCases } from "@/lib/intake/pending";
import { sendStudy } from "@/lib/intake/send";
import { network } from "@/lib/network";
import { walletById } from "@/lib/wallet";
import { lastWallet } from "@/lib/wallet/last-used";
import { type NewCaseActions, NewCaseForm } from "./NewCaseForm";

export function NewCaseScreen({ session, me }: { session: Session; me: Me }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();
  // Freighter has no phone browser, so a phone with no remembered wallet uses Albedo.
  const wallet = useMemo(
    () =>
      walletById(
        lastWallet() ?? (window.matchMedia?.("(pointer: coarse)").matches ? "albedo" : "freighter"),
      ),
    [],
  );
  const contractId = network.casesContractId;
  const [resume, setResume] = useState<PendingCase | null>(() =>
    pendingCases().load(session.account),
  );
  const [attempt, setAttempt] = useState(0);

  const actions = useMemo<NewCaseActions | null>(() => {
    if (!contractId || !me.facility) return null;
    const jurisdiction = me.facility.country;
    return {
      upload: async (draft, files, onProgress) => {
        const store = pendingCases();
        const pending =
          store.load(session.account) ?? (await store.begin(session.account, draft, files));
        return sendStudy({ token: session.token, pending, store, onProgress });
      },
      open: async (input, onStep) => {
        const opened = await openCase(
          { ...input, facility: session.account, jurisdiction },
          {
            server: rpcServer(),
            wallet,
            networkPassphrase: network.passphrase,
            contractId,
            onStep,
          },
        );
        const store = pendingCases();
        const pending = store.load(session.account);
        if (pending) store.save({ ...pending, caseId: opened.caseId });
        return opened;
      },
      link: async (studyId, caseId) => {
        await api.linkStudy(session.token, studyId, caseId);
        await pendingCases().clear(session.account);
      },
      discard: async () => {
        const store = pendingCases();
        const pending = store.load(session.account);
        if (pending && !pending.studyId) {
          await Promise.all(
            pending.files.map((f) =>
              f.uploadId ? cancelUpload(session.token, f.uploadId).catch(() => undefined) : null,
            ),
          );
        }
        await store.clear(session.account);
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
        <h1 className="text-2xl font-bold text-slate-900">
          {t("facility.newCase.cannotOpenTitle")}
        </h1>
        <p className="mt-2">{t("facility.newCase.cannotOpenBody", { network: network.name })}</p>
      </div>
    );
  }
  return (
    <NewCaseForm
      key={attempt}
      actions={actions}
      walletName={wallet.name}
      resume={resume}
      onDiscarded={() => {
        setResume(null);
        setAttempt((n) => n + 1);
      }}
    />
  );
}
