import { MODALITIES, PHASE_LABEL } from "@/lib/modalities";

export function ModalityList() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {MODALITIES.map((m) => (
        <li key={m.key} className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="font-semibold text-slate-900">{m.label}</p>
          <p className="text-sm text-slate-600">{m.specialist}</p>
          <p
            className={`mt-2 inline-block rounded px-2 py-0.5 text-xs ${
              m.phase === "mvp" ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-600"
            }`}
          >
            {PHASE_LABEL[m.phase]}
          </p>
        </li>
      ))}
    </ul>
  );
}
