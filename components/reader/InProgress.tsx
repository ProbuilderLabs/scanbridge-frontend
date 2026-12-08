import { UrgencyBadge } from "@/components/ui/Badge";
import type { Case } from "@/lib/api/schemas";
import { modalityLabel } from "@/lib/cases";
import { cx } from "@/lib/cx";
import { formatRemaining } from "@/lib/format";

/** Cases the reader holds and must report on, soonest deadline first. */
export function InProgress({ cases, now }: { cases: readonly Case[]; now: Date }) {
  const sorted = [...cases].sort(
    (a, b) => (a.deadline?.getTime() ?? 0) - (b.deadline?.getTime() ?? 0),
  );
  return (
    <ul className="divide-y divide-night-line rounded-xl border border-night-line bg-night-raised">
      {sorted.map((c) => {
        const left = c.deadline ? c.deadline.getTime() - now.getTime() : null;
        return (
          <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-4">
            <span className="font-mono font-semibold text-teal-300">#{c.id}</span>
            <span className="flex items-center gap-2 text-slate-300">
              {modalityLabel(c.modality)} <UrgencyBadge urgency={c.urgency} dark /> {c.jurisdiction}
            </span>
            <span
              className={cx(
                "ml-auto font-mono",
                left !== null && left < 3_600_000
                  ? "font-semibold text-amber-300"
                  : "text-slate-50",
              )}
            >
              {left === null
                ? "No deadline"
                : left > 0
                  ? `${formatRemaining(left)} left`
                  : "Report overdue"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
