"use client";

import { ModalityList } from "@/components/ModalityList";
import { CaseLifecycle } from "@/components/site/CaseLifecycle";
import { NetworkStats } from "@/components/site/NetworkStats";
import { ButtonLink } from "@/components/ui/Button";
import type { NetworkStats as NetworkStatsData } from "@/lib/api/stats";
import { publicEnv } from "@/lib/env";
import { useI18n } from "@/lib/i18n";

export function HomeContent({ stats }: { stats: NetworkStatsData | null }) {
  const { t } = useI18n();

  const steps = [
    { title: t("landing.stepUploadTitle"), body: t("landing.stepUploadBody") },
    { title: t("landing.stepFundTitle"), body: t("landing.stepFundBody") },
    { title: t("landing.stepReadTitle"), body: t("landing.stepReadBody") },
    { title: t("landing.stepPayTitle"), body: t("landing.stepPayBody") },
  ];

  const deadlines = [
    { fn: "expire_open", text: t("landing.deadlineExpireOpen") },
    { fn: "expire_claim", text: t("landing.deadlineExpireClaim") },
    { fn: "finalize", text: t("landing.deadlineFinalize") },
  ];

  return (
    <main>
      <section className="mx-auto flex max-w-6xl flex-wrap items-center gap-14 px-6 pt-18 pb-14 sm:px-8">
        <div className="min-w-0 flex-[1_1_480px]">
          <p className="font-mono text-[13px] tracking-[0.08em] text-teal-700 uppercase">
            {t("landing.eyebrow", { network: publicEnv.NEXT_PUBLIC_STELLAR_NETWORK })}
          </p>
          <h1 className="mt-4 text-[40px] leading-[1.05] font-bold tracking-tight text-balance sm:text-[56px]">
            {t("landing.heroTitle")}
          </h1>
          <p className="mt-5 max-w-[560px] text-[19px] leading-relaxed text-slate-600">
            {t("landing.heroBody")}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <ButtonLink href="/sign-in" size="lg">
              {t("landing.ctaFacility")}
            </ButtonLink>
            <a href="/sign-in" className="font-semibold text-teal-700 hover:text-teal-800">
              {t("landing.ctaReader")}
            </a>
          </div>
        </div>
        <CaseLifecycle />
      </section>

      <section
        id="how"
        aria-labelledby="how-heading"
        className="border-y border-slate-200 bg-white"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 sm:px-8">
          <h2 id="how-heading" className="text-[32px] font-bold tracking-tight">
            {t("landing.howHeading")}
          </h2>
          <ol className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-8">
            {steps.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-2">
                <span className="font-mono text-sm text-teal-700">0{i + 1}</span>
                <p className="text-[19px] font-semibold">{s.title}</p>
                <p className="leading-relaxed text-slate-600">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <NetworkStats stats={stats} />

      <section
        id="escrow"
        aria-labelledby="escrow-heading"
        className="mx-auto max-w-6xl px-6 pb-16 sm:px-8"
      >
        <div className="flex flex-wrap gap-10 rounded-2xl bg-slate-900 p-8 text-slate-50 sm:p-12">
          <div className="min-w-0 flex-[1_1_380px]">
            <h2 id="escrow-heading" className="text-[32px] font-bold tracking-tight">
              {t("landing.escrowHeading")}
            </h2>
            <p className="mt-4 text-[17px] leading-relaxed text-slate-300">
              {t("landing.escrowBody")}
            </p>
          </div>
          <ul className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
            {deadlines.map((d) => (
              <li key={d.fn} className="flex flex-wrap gap-x-3 gap-y-1">
                <code className="font-mono text-teal-300">{d.fn}</code>
                <span className="text-slate-200">{d.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="reads"
        aria-labelledby="reads-heading"
        className="border-t border-slate-200 bg-white"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 sm:px-8">
          <h2 id="reads-heading" className="text-[32px] font-bold tracking-tight">
            {t("landing.readsHeading")}
          </h2>
          <div className="mt-7">
            <ModalityList />
          </div>
        </div>
      </section>
    </main>
  );
}
