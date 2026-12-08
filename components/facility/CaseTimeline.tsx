"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import type { CaseHistoryItem } from "@/lib/api/schemas";
import { formatDayTime } from "@/lib/format";
import { explorerTxUrl } from "@/lib/network";

const CHAIN_EVENT_SENTENCE: Record<string, string> = {
  case_opened: "Case opened on the contract",
  case_offered: "Shortlist offered to eligible readers",
  case_claimed: "Case claimed by a reader",
  report_submitted: "Report fingerprint submitted onchain",
  case_paid: "Paid out to the reader",
  case_cancelled: "Case cancelled and refunded",
  case_expired: "Claim window expired and refunded",
  claim_lapsed: "Reader claim lapsed and case reopened",
  case_disputed: "Case disputed by the facility",
  dispute_resolved: "Dispute resolved by an arbiter",
};

export function describeHistoryEvent(item: CaseHistoryItem): string {
  if (item.source === "chain") {
    return CHAIN_EVENT_SENTENCE[item.kind] ?? item.kind;
  }
  const trimmed = item.reason.trim();
  if (trimmed.length > 0) return trimmed;
  return `${item.agent}: ${item.decision}`;
}

export function CaseTimeline({ caseId, token }: { caseId: string; token: string }) {
  const history = useQuery({
    queryKey: keys.caseHistory(caseId),
    queryFn: ({ signal }) => api.caseHistory(token, caseId, signal),
  });

  return (
    <Card className="p-6">
      <h2 className="font-semibold text-slate-900">Case history</h2>

      {history.isPending ? (
        <div role="status" aria-label="Loading case history" className="mt-4 space-y-2.5">
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
        </div>
      ) : history.isError ? (
        <div className="mt-3 text-sm text-slate-600">
          <p>Could not load case history.</p>
          <Button variant="secondary" className="mt-3" onClick={() => history.refetch()}>
            Try again
          </Button>
        </div>
      ) : history.data.events.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">No history events recorded yet.</p>
      ) : (
        <ol className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4 text-sm">
          {history.data.events.map((item, idx) => {
            const tx = item.txHash;
            const url = tx ? explorerTxUrl(tx) : null;
            const key = `${item.source}-${item.time}-${tx ?? idx}`;
            return (
              <li key={key} className="flex flex-col gap-1">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-800">{describeHistoryEvent(item)}</span>
                  <span className="shrink-0 font-mono text-xs text-slate-500">
                    {formatDayTime(new Date(item.time))}
                  </span>
                </div>
                {tx && (
                  <div className="font-mono text-xs">
                    {url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-teal-700 hover:underline"
                      >
                        {tx.slice(0, 4)}…{tx.slice(-4)}
                      </a>
                    ) : (
                      <span className="text-slate-500">
                        {tx.length > 10 ? `${tx.slice(0, 4)}…${tx.slice(-4)}` : tx}
                      </span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
