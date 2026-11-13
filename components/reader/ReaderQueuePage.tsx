"use client";

import { useMemo } from "react";
import type { Me, Session } from "@/lib/api/schemas";
import { claimCase, setAvailability } from "@/lib/chain/reader";
import { rpcServer } from "@/lib/chain/server";
import { network } from "@/lib/network";
import { walletById } from "@/lib/wallet";
import { lastWallet } from "@/lib/wallet/last-used";
import { type QueueActions, QueueScreen } from "./QueueScreen";

export function ReaderQueuePage({ session, me }: { session: Session; me: Me }) {
  const actions = useMemo<QueueActions | null>(() => {
    const cases = network.casesContractId;
    const registry = network.registryContractId;
    if (!cases || !registry) return null;
    const base = {
      server: rpcServer(),
      wallet: walletById(lastWallet() ?? "freighter"),
      networkPassphrase: network.passphrase,
    };
    return {
      claim: (caseId, onStep) =>
        claimCase(session.account, caseId, { ...base, contractId: cases, onStep }),
      setAvailable: (available, onStep) =>
        setAvailability(session.account, available, { ...base, contractId: registry, onStep }),
    };
  }, [session.account]);

  if (!actions) {
    return (
      <p className="max-w-xl text-slate-300">
        No contracts are set for the {network.name} network. Set NEXT_PUBLIC_CASES_CONTRACT_ID and
        NEXT_PUBLIC_REGISTRY_CONTRACT_ID and reload.
      </p>
    );
  }
  return <QueueScreen session={session} me={me} actions={actions} />;
}
