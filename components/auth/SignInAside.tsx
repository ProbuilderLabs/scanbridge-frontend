"use client";

import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { Logo } from "@/components/ui/Logo";
import { useI18n } from "@/lib/i18n";
import { network } from "@/lib/network";

export function SignInAside() {
  const { t } = useI18n();
  const points = [t("signIn.pointFacility"), t("signIn.pointSpecialist"), t("signIn.pointOnchain")];

  return (
    <aside className="flex min-w-0 flex-[1_1_420px] flex-col justify-between gap-12 bg-slate-900 p-8 text-slate-50 sm:p-14">
      <div className="flex items-center justify-between gap-4">
        <Logo dark />
        <LanguageSwitcher dark />
      </div>
      <div className="max-w-[460px]">
        <h2 className="text-[40px] leading-[1.1] font-bold tracking-tight">{t("signIn.title")}</h2>
        <p className="mt-4 text-[17px] leading-relaxed text-slate-300">{t("signIn.body")}</p>
        <ul className="mt-8 flex flex-col gap-3.5 text-[15px] text-slate-200">
          {points.map((p) => (
            <li key={p} className="flex items-start gap-3">
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                aria-hidden="true"
                className="mt-px shrink-0"
              >
                <path
                  d="M4 10.5l4 4 8-9"
                  stroke="#5eead4"
                  strokeWidth="2"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {p}
            </li>
          ))}
        </ul>
      </div>
      <p className="font-mono text-[13px] text-slate-400">
        {t("signIn.networkLabel", { network: network.name })}
      </p>
    </aside>
  );
}
