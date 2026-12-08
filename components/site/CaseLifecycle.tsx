import { UrgencyBadge } from "@/components/ui/Badge";

const steps = [
  { title: "Funded in escrow", detail: "25.00 USDC · 02:04", done: true },
  {
    title: "Offered to 3 radiologists",
    detail: "Claimed by a radiologist in Accra · 02:11",
    done: true,
  },
  { title: "Report signed", detail: "Critical finding flagged · 02:38", done: true },
  { title: "Paid on acceptance", detail: "22.50 USDC to the reader, instantly", done: false },
];

/** The hero's worked example: one STAT case from escrow to payout. */
export function CaseLifecycle() {
  return (
    <figure className="min-w-0 flex-[1_1_420px] rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_24px_48px_-24px_rgba(15,23,42,0.25)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[13px] text-slate-600">Case #1042</p>
          <p className="mt-1 text-lg font-semibold">Chest X-ray, PA view</p>
        </div>
        <UrgencyBadge urgency="Stat" />
      </div>
      <ol className="mt-6 flex flex-col">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3.5 pb-4 last:pb-0">
            <span className="flex flex-col items-center">
              <span
                aria-hidden="true"
                className={
                  s.done
                    ? "mt-1 size-3 rounded-full bg-teal-700"
                    : "mt-1 size-3 rounded-full border-2 border-teal-700"
                }
              />
              {i < steps.length - 1 && (
                <span aria-hidden="true" className="mt-1 w-px flex-1 bg-slate-200" />
              )}
            </span>
            <div>
              <p className="font-semibold">{s.title}</p>
              <p className="mt-0.5 text-sm text-slate-600">{s.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <figcaption className="mt-5 border-t border-slate-200 pt-4 text-[13px] text-slate-600">
        Example case. Every step is a contract event anyone can check.
      </figcaption>
    </figure>
  );
}
