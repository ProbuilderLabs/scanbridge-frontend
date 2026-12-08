import Link from "next/link";
import { StatusLabel, UrgencyBadge } from "@/components/ui/Badge";
import type { Case } from "@/lib/api/schemas";
import { caseHolder, modalityLabel, nextDeadline } from "@/lib/cases";
import { cx } from "@/lib/cx";
import { formatDayTime, formatUsdc } from "@/lib/format";

const th = "px-5 py-3 text-left text-[13px] font-semibold text-slate-600";
const td = "px-5 py-4 align-top";

export function CaseTable({ cases, now }: { cases: readonly Case[]; now: Date }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse">
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            <th className={th}>Case</th>
            <th className={th}>Study</th>
            <th className={th}>Urgency</th>
            <th className={th}>Status</th>
            <th className={th}>Next deadline</th>
            <th className={cx(th, "text-right")}>Price</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => {
            const deadline = nextDeadline(c, now);
            return (
              <tr key={c.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className={td}>
                  <Link
                    href={`/facility/cases/${c.id}`}
                    className="font-mono font-semibold text-teal-700 hover:underline"
                  >
                    #{c.id}
                  </Link>
                  <span className="mt-0.5 block text-[13px] text-slate-600">
                    {formatDayTime(c.openedAt)}
                  </span>
                </td>
                <td className={td}>{modalityLabel(c.modality)}</td>
                <td className={td}>
                  <UrgencyBadge urgency={c.urgency} />
                </td>
                <td className={td}>
                  <span className="font-medium text-slate-900">
                    <StatusLabel status={c.status} />
                  </span>
                  <span className="mt-0.5 block text-[13px] text-slate-600">{caseHolder(c)}</span>
                </td>
                <td className={td}>
                  <span
                    className={cx(
                      "font-mono font-medium",
                      deadline.soon
                        ? "text-amber-700"
                        : deadline.main === "Done"
                          ? "text-slate-600"
                          : "text-slate-900",
                    )}
                  >
                    {deadline.main}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-slate-600">{deadline.note}</span>
                </td>
                <td className={cx(td, "text-right font-mono")}>{formatUsdc(c.price)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function CaseTableSkeleton() {
  return (
    <div role="status" aria-label="Loading cases" className="divide-y divide-slate-100">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex animate-pulse gap-6 px-5 py-5">
          <span className="h-4 w-16 rounded bg-slate-200" />
          <span className="h-4 w-40 rounded bg-slate-200" />
          <span className="h-4 w-20 rounded bg-slate-200" />
          <span className="h-4 flex-1 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}
