"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card, Stat } from "@/components/ui/Card";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import type { Earnings, Payout, Reader } from "@/lib/api/schemas";
import { modalityLabel } from "@/lib/cases";
import { DEFAULT_FEE_BPS } from "@/lib/domain";
import { formatDay, formatUsdc, readerShare } from "@/lib/format";
import { explorerTxUrl } from "@/lib/network";

const PAGE = 20;
// Payouts land when facilities accept, so a minute is fresh enough.
const REFRESH_MS = 60_000;

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });

const HOW: Record<Payout["status"], string> = {
  Paid: "Paid in full",
  Split: "Split by the arbiter",
};

/** What this month's payouts add up to; months are keyed "YYYY-MM" in UTC. */
function paidThisMonth(earnings: Earnings, now: Date): bigint {
  const key = now.toISOString().slice(0, 7);
  return BigInt(earnings.months.find((m) => m.month === key)?.total ?? "0");
}

export function EarningsScreen({
  account,
  reader,
  balance,
  now = new Date(),
}: {
  account: string;
  reader: Reader | null;
  /** Reads the wallet's USDC; null when no token contract is set for the network. */
  balance: (() => Promise<bigint | null>) | null;
  now?: Date;
}) {
  const earnings = useInfiniteQuery({
    queryKey: keys.earnings(account, PAGE),
    queryFn: ({ pageParam, signal }) =>
      api.readerEarnings(account, { before: pageParam, limit: PAGE }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.payouts.length === PAGE ? last.payouts.at(-1)?.caseId : undefined,
    refetchInterval: REFRESH_MS,
  });
  const wallet = useQuery({
    queryKey: keys.usdcBalance(account),
    queryFn: () => (balance ? balance() : null),
    enabled: !!balance,
    refetchInterval: REFRESH_MS,
  });

  const first = earnings.data?.pages[0];
  const payouts = earnings.data?.pages.flatMap((p) => p.payouts) ?? [];
  const inReview = first
    ? readerShare(BigInt(first.inProgress.Reported.gross), DEFAULT_FEE_BPS)
    : null;
  const disputed = first?.inProgress.Disputed.count ?? 0;

  return (
    <div className="mx-auto max-w-[1100px] text-slate-200">
      <title>Earnings · ScanBridge</title>
      <h1 className="text-3xl font-bold text-slate-50">Earnings</h1>
      <p className="mt-1 text-slate-400">
        Paid by the contract straight to your wallet when a report is accepted or its review window
        ends.
      </p>

      {wallet.data === null && balance && (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-amber-700 bg-amber-950 px-5 py-4 text-amber-100"
        >
          Your wallet has no USDC trustline, so payouts to it would fail. Add USDC in your wallet
          before a facility accepts your next report.
        </p>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat
          dark
          label="Wallet balance"
          value={
            !balance || wallet.isError ? (
              <span className="text-base text-slate-400">Unavailable</span>
            ) : wallet.isPending ? (
              <span role="status" aria-label="Loading balance" className="text-slate-500">
                …
              </span>
            ) : wallet.data === null ? (
              <span className="text-base text-slate-400">No USDC trustline</span>
            ) : (
              formatUsdc(wallet.data)
            )
          }
          unit={wallet.data != null ? "USDC" : undefined}
        />
        <Stat
          dark
          label={`Paid in ${MONTH.format(now)}`}
          value={first ? formatUsdc(paidThisMonth(first, now)) : "…"}
        />
        <Stat
          dark
          label="In review, not yet paid"
          value={inReview === null ? "…" : formatUsdc(inReview)}
        />
      </div>
      {disputed > 0 && (
        <p className="mt-3 text-sm text-slate-400">
          {disputed === 1 ? "1 case is" : `${disputed} cases are`} in dispute. An arbiter decides
          how its price is shared.
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-start gap-5">
        <Card dark className="min-w-0 flex-[999_1_520px]">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-night-line px-5 py-4">
            <h2 className="text-lg font-semibold text-slate-50">Payouts</h2>
            {first && first.paid.cases > 0 && (
              <p className="text-sm text-slate-400">
                <span className="font-mono text-slate-200">{formatUsdc(first.paid.total)}</span>{" "}
                USDC over {first.paid.cases} {first.paid.cases === 1 ? "case" : "cases"}
              </p>
            )}
          </div>
          {earnings.isPending ? (
            <div
              role="status"
              aria-label="Loading payouts"
              className="m-5 h-40 animate-pulse rounded-lg bg-night"
            />
          ) : earnings.isError && payouts.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="font-semibold text-slate-50">We could not load your payouts</p>
              <p className="mt-1 text-slate-400">
                Your money is safe onchain; only this list failed.
              </p>
              <Button variant="bright" className="mt-4" onClick={() => earnings.refetch()}>
                Try again
              </Button>
            </div>
          ) : payouts.length === 0 ? (
            <div className="px-5 py-8 text-center text-slate-400">
              <p className="font-semibold text-slate-50">No payouts yet</p>
              <p className="mt-1">
                When a facility accepts your report, or its review window ends, the payout shows up
                here with its transaction.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-[15px]">
                  <thead>
                    <tr className="text-left text-[13px] text-slate-400">
                      <th scope="col" className="px-5 py-3 font-semibold">
                        Date
                      </th>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        Case
                      </th>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        How
                      </th>
                      <th scope="col" className="px-3 py-3 text-right font-semibold">
                        Amount
                      </th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold">
                        Transaction
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.map((p) => (
                      <PayoutRow key={p.caseId} payout={p} />
                    ))}
                  </tbody>
                </table>
              </div>
              {earnings.hasNextPage && (
                <div className="border-t border-night-line px-5 py-4">
                  <Button
                    variant="dark"
                    disabled={earnings.isFetchingNextPage}
                    onClick={() => earnings.fetchNextPage()}
                  >
                    {earnings.isFetchingNextPage ? "Loading" : "Show older payouts"}
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>

        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <Card dark className="p-5">
            <h2 className="text-lg font-semibold text-slate-50">Track record</h2>
            <p className="mt-1 text-sm text-slate-400">Kept onchain by the registry</p>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              <Figure label="Completed" value={reader?.completed} />
              <Figure label="Claims lapsed" value={reader?.claimExpired} />
              <Figure label="Disputes won" value={reader?.disputesWon} />
              <Figure label="Disputes lost" value={reader?.disputesLost} />
            </dl>
          </Card>
          <section className="flex flex-col gap-2.5 rounded-xl border border-dashed border-slate-700 bg-night-raised p-5">
            <h2 className="text-lg font-semibold text-slate-50">Cash out to your bank</h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Withdraw USDC to cedis, naira or pounds through a regulated Stellar anchor. Coming in
              a later milestone.
            </p>
            <Button variant="dark" disabled>
              Withdraw
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}

function PayoutRow({ payout: p }: { payout: Payout }) {
  const url = p.settledTx ? explorerTxUrl(p.settledTx) : null;
  return (
    <tr className="border-t border-night-line">
      <td className="px-5 py-3 text-slate-300">{formatDay(p.settledAt)}</td>
      <td className="px-3 py-3">
        <span className="font-mono text-slate-50">#{p.caseId}</span>
        <span className="block text-[13px] text-slate-400">{modalityLabel(p.modality)}</span>
      </td>
      <td className="px-3 py-3 text-slate-300">{HOW[p.status]}</td>
      <td className="px-3 py-3 text-right font-mono text-slate-50">{formatUsdc(p.readerAmount)}</td>
      <td className="px-5 py-3 text-right">
        {url && p.settledTx ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Payout transaction for case ${p.caseId}`}
            className="font-mono text-[13px] text-teal-300 hover:text-teal-200"
          >
            {p.settledTx.slice(0, 4)}…{p.settledTx.slice(-4)}
          </a>
        ) : (
          <span className="text-[13px] text-slate-500">
            {p.settledTx ? "Local" : "Not recorded"}
          </span>
        )}
      </td>
    </tr>
  );
}

function Figure({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div>
      <dt className="text-[13px] text-slate-400">{label}</dt>
      <dd className="mt-0.5 font-mono text-[22px] text-slate-50">{value ?? "…"}</dd>
    </div>
  );
}
