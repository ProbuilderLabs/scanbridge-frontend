"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, Stat } from "@/components/ui/Card";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import { type CaseFilter, filterByKey, filterCount, visibleFilters } from "@/lib/cases";
import { cx } from "@/lib/cx";
import { formatUsdc } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { CaseTable, CaseTableSkeleton } from "./CaseTable";
import { PendingCaseCard } from "./PendingCaseCard";

const PAGE = 20;
// Cases move on the chain without the facility doing anything; keep up.
const REFRESH_MS = 30_000;

export function CasesScreen({ account, token }: { account: string; token?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filter = filterByKey(params.get("show"));
  const now = useNow();

  const summary = useQuery({
    queryKey: keys.facilitySummary(account),
    queryFn: ({ signal }) => api.facilitySummary(account, signal),
    refetchInterval: REFRESH_MS,
  });

  const filters = { facility: account, status: filter.statuses, limit: PAGE };
  const cases = useInfiniteQuery({
    queryKey: keys.cases(filters),
    queryFn: ({ pageParam, signal }) => api.listCases({ ...filters, before: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
    refetchInterval: REFRESH_MS,
  });

  const choose = (next: CaseFilter) => {
    const query = next.key === "all" ? "" : `?show=${next.key}`;
    router.replace(`${pathname}${query}`, { scroll: false });
  };

  const rows = cases.data?.pages.flatMap((p) => p.cases) ?? [];
  const total = summary.data ? filterCount(filterByKey("all"), summary.data) : null;

  return (
    <div className="mx-auto max-w-[1100px]">
      <title>Cases · ScanBridge</title>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Cases</h1>
          <p className="mt-1 text-slate-600">
            Timers count down to the next deadline on the contract.
          </p>
        </div>
        <ButtonLink href="/facility/new">New case</ButtonLink>
      </div>

      {token && <PendingCaseCard account={account} token={token} />}

      <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4">
        <Stat
          label="Held in escrow"
          value={summary.data ? formatUsdc(summary.data.held) : "–"}
          unit="USDC"
        />
        <Stat label="Waiting for a reader" value={summary.data?.counts.Open ?? "–"} />
        <Stat label="Being read" value={summary.data?.counts.Claimed ?? "–"} />
        <Stat label="Ready for your review" value={summary.data?.counts.Reported ?? "–"} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <fieldset className="flex flex-wrap gap-1 border-b border-slate-200 px-3 pt-3">
          <legend className="sr-only">Filter cases</legend>
          {visibleFilters(summary.data, filter).map((f) => {
            const count = filterCount(f, summary.data);
            const active = f.key === filter.key;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={active}
                onClick={() => choose(f)}
                className={cx(
                  "-mb-px min-h-11 border-b-2 px-3 font-medium",
                  active
                    ? "border-teal-700 font-semibold text-teal-900"
                    : "border-transparent text-slate-600 hover:text-slate-900",
                )}
              >
                {f.label}{" "}
                {count !== null && (
                  <span className="font-mono text-[13px] text-slate-500">{count}</span>
                )}
              </button>
            );
          })}
        </fieldset>

        {cases.isPending ? (
          <CaseTableSkeleton />
        ) : cases.isError && rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-semibold text-slate-900">We could not load your cases</p>
            <p className="mt-1 text-slate-600">
              Check your connection. Nothing on the contract has changed.
            </p>
            <Button variant="secondary" className="mt-4" onClick={() => cases.refetch()}>
              Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <Empty filter={filter} total={total} />
        ) : (
          <>
            <CaseTable cases={rows} now={now} />
            {cases.hasNextPage && (
              <div className="border-t border-slate-100 p-4 text-center">
                <Button
                  variant="secondary"
                  busy={cases.isFetchingNextPage}
                  onClick={() => cases.fetchNextPage()}
                >
                  Show older cases
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

function Empty({ filter, total }: { filter: CaseFilter; total: number | null }) {
  if (filter.key !== "all" && total !== 0) {
    return (
      <p className="px-5 py-12 text-center text-slate-600">
        No cases in <span className="font-semibold">{filter.label.toLowerCase()}</span> right now.
      </p>
    );
  }
  return (
    <div className="px-5 py-14 text-center">
      <p className="text-lg font-semibold text-slate-900">No cases yet</p>
      <p className="mx-auto mt-1 max-w-sm text-slate-600">
        Upload an X-ray or ECG and fund the read. A verified specialist picks it up and the timer
        starts here.
      </p>
      <ButtonLink href="/facility/new" className="mt-5">
        Open your first case
      </ButtonLink>
    </div>
  );
}
