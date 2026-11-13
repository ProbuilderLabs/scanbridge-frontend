"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import type { Me, MyOffer, Session } from "@/lib/api/schemas";
import type { SendStep } from "@/lib/chain/send";
import { formatWindow } from "@/lib/chain/tiers";
import { useNow } from "@/lib/useNow";
import { AvailabilitySwitch } from "./AvailabilitySwitch";
import { InProgress } from "./InProgress";
import { type ClaimState, OfferCard } from "./OfferCard";

export interface QueueActions {
  claim(caseId: string, onStep: (step: SendStep) => void): Promise<unknown>;
  setAvailable(available: boolean, onStep: (step: SendStep) => void): Promise<unknown>;
}

const STEP_LABEL: Record<SendStep, string> = {
  prepare: "Checking",
  sign: "Confirm in your wallet",
  submit: "Sending",
  confirm: "Waiting for the network",
};

// Offers last minutes, so the list refreshes often.
const OFFERS_REFRESH_MS = 10_000;

export const offersQuery = (session: Session) => ({
  queryKey: keys.myOffers(session.account),
  queryFn: ({ signal }: { signal: AbortSignal }) => api.myOffers(session.token, signal),
  refetchInterval: OFFERS_REFRESH_MS,
});

export function QueueScreen({
  session,
  me,
  actions,
}: {
  session: Session;
  me: Me;
  actions: QueueActions;
}) {
  const queryClient = useQueryClient();
  const now = useNow();
  const offers = useQuery(offersQuery(session));
  const heldFilters = { reader: session.account, status: "Claimed" as const, limit: 50 };
  const held = useQuery({
    queryKey: keys.cases(heldFilters),
    queryFn: ({ signal }) => api.listCases(heldFilters, signal),
    refetchInterval: 30_000,
  });

  const [claims, setClaims] = useState<Record<string, ClaimState>>({});
  const [claimed, setClaimed] = useState<{ caseId: string; reportWindow: number | null } | null>(
    null,
  );
  // The indexer takes a few seconds to see a change, so a confirmed switch wins until then.
  const [availableNow, setAvailableNow] = useState<boolean | null>(null);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const available = availableNow ?? me.reader?.available ?? false;
  const claiming = Object.values(claims).some((c) => c.busy);

  const claim = async (offer: MyOffer) => {
    const set = (state: ClaimState) => setClaims((all) => ({ ...all, [offer.caseId]: state }));
    set({ busy: true, label: STEP_LABEL.prepare });
    setClaimed(null);
    try {
      await actions.claim(offer.caseId, (step) => set({ busy: true, label: STEP_LABEL[step] }));
      set({ busy: false });
      setClaimed({ caseId: offer.caseId, reportWindow: offer.reportWindow });
      queryClient.setQueryData(
        keys.myOffers(session.account),
        (old: { offers: MyOffer[] } | undefined) =>
          old ? { offers: old.offers.filter((o) => o.caseId !== offer.caseId) } : old,
      );
      queryClient.invalidateQueries({ queryKey: keys.allCases });
    } catch (error) {
      set({ busy: false, error: error instanceof Error ? error.message : "The claim failed." });
    }
  };

  const toggle = async (next: boolean) => {
    setSwitching(true);
    setSwitchError(null);
    try {
      await actions.setAvailable(next, () => undefined);
      setAvailableNow(next);
      queryClient.invalidateQueries({ queryKey: keys.me(session.account) });
    } catch (error) {
      setSwitchError(error instanceof Error ? error.message : "The change failed.");
    } finally {
      setSwitching(false);
    }
  };

  const list = offers.data?.offers ?? [];
  return (
    <div className="mx-auto max-w-[1100px] text-slate-200">
      <title>Queue · ScanBridge</title>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-50">Queue</h1>
          <p className="mt-1 text-slate-400">
            Offers come from the router. The first reader to claim gets the case.
          </p>
        </div>
        <AvailabilitySwitch
          available={available}
          busy={switching}
          error={switchError}
          now={now}
          timezone={me.reader?.timezone ?? "UTC"}
          onChange={toggle}
        />
      </div>

      {claimed && (
        <p
          role="status"
          className="mt-6 rounded-xl border border-teal-700 bg-teal-950 px-5 py-4 text-teal-100"
        >
          Case #{claimed.caseId} is yours.
          {claimed.reportWindow
            ? ` The report is due within ${formatWindow(claimed.reportWindow)}.`
            : ""}{" "}
          It is listed under In progress.
        </p>
      )}

      <section className="mt-8" aria-labelledby="offers-heading">
        <h2
          id="offers-heading"
          className="text-sm font-semibold tracking-wide text-slate-400 uppercase"
        >
          Offered to you
        </h2>
        <div className="mt-3 flex flex-col gap-4">
          {offers.isPending ? (
            <div
              role="status"
              aria-label="Loading offers"
              className="h-32 animate-pulse rounded-xl bg-night-raised"
            />
          ) : offers.isError && list.length === 0 ? (
            <div className="rounded-xl border border-night-line bg-night-raised px-5 py-8 text-center">
              <p className="font-semibold text-slate-50">We could not load your offers</p>
              <p className="mt-1 text-slate-400">
                Offers you miss now go to the next reader, so check your connection.
              </p>
              <Button variant="bright" className="mt-4" onClick={() => offers.refetch()}>
                Try again
              </Button>
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-xl border border-night-line bg-night-raised px-5 py-8 text-center text-slate-400">
              {available ? (
                <>
                  <p className="font-semibold text-slate-50">No offers right now</p>
                  <p className="mt-1">
                    Cases that match your modalities and licence appear here as soon as you are
                    shortlisted.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-slate-50">You are not taking cases</p>
                  <p className="mt-1">Turn on Available to start getting offers.</p>
                </>
              )}
            </div>
          ) : (
            list.map((o) => (
              <OfferCard
                key={o.caseId}
                offer={o}
                now={now}
                state={claims[o.caseId]}
                disabled={claiming}
                onClaim={() => claim(o)}
              />
            ))
          )}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="progress-heading">
        <h2
          id="progress-heading"
          className="text-sm font-semibold tracking-wide text-slate-400 uppercase"
        >
          In progress
        </h2>
        <div className="mt-3">
          {held.isPending ? (
            <div
              role="status"
              aria-label="Loading your cases"
              className="h-16 animate-pulse rounded-xl bg-night-raised"
            />
          ) : held.isError ? (
            <p className="text-slate-400">
              Your claimed cases could not be loaded.{" "}
              <button
                type="button"
                className="font-semibold text-teal-300"
                onClick={() => held.refetch()}
              >
                Try again
              </button>
            </p>
          ) : held.data.cases.length === 0 ? (
            <p className="text-slate-400">
              Nothing claimed. Cases you claim stay here until you report.
            </p>
          ) : (
            <InProgress cases={held.data.cases} now={now} />
          )}
        </div>
      </section>

      <p className="mt-10 rounded-xl border border-night-line px-5 py-4 text-sm text-slate-400">
        Missing a report deadline sends the case back to the queue and counts against your
        reliability, which the router uses to rank offers. Turn off Available when you step away.
      </p>
    </div>
  );
}
