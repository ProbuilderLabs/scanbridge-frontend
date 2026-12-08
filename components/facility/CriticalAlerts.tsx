import Link from "next/link";
import type { CriticalAlert } from "@/lib/api/schemas";
import { modalityLabel } from "@/lib/cases";
import { formatDayTime } from "@/lib/format";

/**
 * Critical findings the facility has not acknowledged, shown above every
 * facility page until someone acts. The case already open is left out: its
 * own banner asks for the acknowledgement.
 */
export function CriticalAlerts({
  alerts,
  openCaseId,
}: {
  alerts: readonly CriticalAlert[];
  openCaseId?: string | null;
}) {
  const shown = alerts.filter((a) => a.caseId !== openCaseId);
  if (shown.length === 0) return null;
  return (
    <section
      role="alert"
      aria-label="Critical findings"
      className="mx-auto mb-6 max-w-[1100px] rounded-xl border border-red-300 bg-red-50 px-5 py-4 text-red-900"
    >
      <p className="font-semibold">
        {shown.length === 1
          ? "A report has a critical finding. Act on it now."
          : `${shown.length} reports have critical findings. Act on them now.`}
      </p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {shown.map((a) => (
          <li key={a.caseId} className="flex flex-wrap items-baseline gap-x-3 text-sm">
            <Link
              href={`/facility/cases/${a.caseId}`}
              className="font-semibold underline underline-offset-4"
            >
              Open case #{a.caseId}
            </Link>
            <span>
              {modalityLabel(a.modality)}, {a.urgency.toLowerCase()}, reported{" "}
              {formatDayTime(a.reportedAt)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
