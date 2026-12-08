"use client";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { CaseHistoryEntry } from "@/lib/api/schemas";
import { formatDayTime } from "@/lib/format";
import { explorerTxUrl } from "@/lib/network";

const CONTRACT_EVENT_LABELS: Record<string, string> = {
  case_opened: "Case opened and escrowed on the contract",
  case_claimed: "Case claimed by a specialist reader",
  report_submitted: "Signed report hash submitted onchain",
  case_disputed: "Case disputed by the facility",
  case_paid: "Escrow released to the reader",
  case_refunded: "Escrow refunded to the facility",
  case_split: "Escrow split between facility and reader",
  case_expired: "Open claim window expired",
  claim_expired: "Reader claim window expired; case reopened",
};

export function describeHistoryEntry(entry: CaseHistoryEntry): string {
  if (entry.type === "contract_event") {
    return CONTRACT_EVENT_LABELS[entry.kind] ?? entry.kind;
  }
  const trimmedReason = entry.reason.trim();
  if (trimmedReason.length > 0) {
    return trimmedReason;
  }
  return `${entry.agent}: ${entry.decision}`;
}

function shortTxHash(hash: string): string {
  return hash.length > 14 ? `${hash.slice(0, 6)}…${hash.slice(-6)}` : hash;
}

export interface CaseTimelineProps {
  entries: readonly CaseHistoryEntry[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export function CaseTimeline({ entries, isLoading, isError, onRetry }: CaseTimelineProps) {
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-slate-900">Case timeline</h2>

      {isLoading && (
        <p role="status" className="mt-4 text-sm text-slate-600">
          Loading case timeline…
        </p>
      )}

      {!isLoading && isError && (
        <div className="mt-4 space-y-3 text-sm text-slate-600">
          <p role="alert" className="text-red-800">
            Could not load case history.
          </p>
          {onRetry && (
            <Button variant="secondary" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      )}

      {!isLoading && !isError && (!entries || entries.length === 0) && (
        <p className="mt-4 text-sm text-slate-600">No timeline events recorded yet.</p>
      )}

      {!isLoading && !isError && entries && entries.length > 0 && (
        <ol className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4 text-sm">
          {entries.map((entry, idx) => {
            const txUrl = entry.txHash ? explorerTxUrl(entry.txHash) : null;
            return (
              <li
                key={`${entry.type}-${entry.time.toISOString()}-${entry.txHash ?? idx}`}
                className="flex flex-col gap-1"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="text-slate-800">{describeHistoryEntry(entry)}</span>
                  <span className="shrink-0 font-mono text-xs text-slate-600">
                    {formatDayTime(entry.time)}
                  </span>
                </div>
                {entry.txHash && (
                  <div className="text-xs">
                    {txUrl ? (
                      <a
                        href={txUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-teal-700 hover:underline"
                      >
                        tx {shortTxHash(entry.txHash)}
                      </a>
                    ) : (
                      <span className="font-mono text-slate-500">
                        tx {shortTxHash(entry.txHash)}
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
