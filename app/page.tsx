import { ModalityList } from "@/components/ModalityList";
import { CaseLifecycle } from "@/components/site/CaseLifecycle";
import { NetworkStats } from "@/components/site/NetworkStats";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { ButtonLink } from "@/components/ui/Button";
import { fetchNetworkStats } from "@/lib/api/stats";
import { publicEnv } from "@/lib/env";

const steps = [
  {
    title: "Upload",
    body: "The radiographer drops the scan. Patient details are removed in the browser, before anything leaves the hospital.",
  },
  {
    title: "Fund and match",
    body: "The fee goes into escrow and the router offers the case to the best available verified specialist for that modality.",
  },
  {
    title: "Read",
    body: "The specialist reads in the workstation and signs a structured report. A critical finding pages the facility at once.",
  },
  {
    title: "Pay",
    body: "The facility accepts, or the review window passes, and the contract pays the reader in USDC wherever they live.",
  },
];

const deadlines = [
  { fn: "expire_open", text: "Nobody claimed in time: full refund." },
  { fn: "expire_claim", text: "Claimed but no report: back to the queue." },
  { fn: "finalize", text: "Review window passed: the reader is paid." },
];

export default async function Home() {
  const stats = await fetchNetworkStats();
  return (
    <>
      <SiteHeader />
      <main>
        <section className="mx-auto flex max-w-6xl flex-wrap items-center gap-14 px-6 pt-18 pb-14 sm:px-8">
          <div className="min-w-0 flex-[1_1_480px]">
            <p className="font-mono text-[13px] tracking-[0.08em] text-teal-700 uppercase">
              {publicEnv.NEXT_PUBLIC_STELLAR_NETWORK} · open source
            </p>
            <h1 className="mt-4 text-[40px] leading-[1.05] font-bold tracking-tight text-balance sm:text-[56px]">
              Every scan read by a specialist, wherever they are.
            </h1>
            <p className="mt-5 max-w-[560px] text-[19px] leading-relaxed text-slate-600">
              Hospitals own the machines. Specialists are scarce. ScanBridge sends X-rays and ECGs
              to verified specialists anywhere, holds the fee in escrow on Stellar and pays the
              reader the moment the report is accepted.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <ButtonLink href="/sign-in" size="lg">
                Send your first case
              </ButtonLink>
              <a href="/register" className="font-semibold text-teal-700 hover:text-teal-800">
                Read as a specialist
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
              How it works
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
                Funds are safe even if we disappear
              </h2>
              <p className="mt-4 text-[17px] leading-relaxed text-slate-300">
                The fee sits in a public contract, not with us. Every deadline can be triggered by
                anyone, so an unclaimed case always refunds the facility and an accepted report
                always pays the reader.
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
              What gets read
            </h2>
            <div className="mt-7">
              <ModalityList />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
