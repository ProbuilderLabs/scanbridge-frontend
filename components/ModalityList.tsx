import { MODALITIES } from "@/lib/modalities";

const live = MODALITIES.filter((m) => m.phase === "mvp");
const next = MODALITIES.filter((m) => m.phase === "phase2");
const later = MODALITIES.filter((m) => m.phase === "phase3");

export function ModalityList() {
  return (
    <div>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-4">
        {live.map((m) => (
          <li key={m.key} className="rounded-xl border border-slate-200 p-5">
            <span className="text-[13px] font-semibold text-teal-700">Live now</span>
            <p className="mt-2 text-[19px] font-semibold">{m.label}</p>
            <p className="mt-1 text-[15px] text-slate-600">{m.inputs}</p>
          </li>
        ))}
        <li className="rounded-xl border border-slate-200 p-5">
          <span className="text-[13px] font-semibold text-slate-600">Next</span>
          <p className="mt-2 text-[19px] font-semibold">{next.map((m) => m.label).join(" and ")}</p>
          <p className="mt-1 text-[15px] text-slate-600">Obstetric, abdominal and cardiac</p>
        </li>
      </ul>
      <p className="mt-4 text-sm text-slate-600">Later: {later.map((m) => m.label).join(", ")}.</p>
    </div>
  );
}
