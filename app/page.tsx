import Link from "next/link";
import { ModalityList } from "@/components/ModalityList";
import { publicEnv } from "@/lib/env";

const steps = [
  {
    title: "Upload",
    body: "The facility uploads the scan. Patient details are removed in the browser, before anything leaves the hospital.",
  },
  {
    title: "Match",
    body: "Agents check the study, fund the case in USDC escrow and offer it to the best available verified specialist.",
  },
  {
    title: "Read",
    body: "The specialist reads the study in the workstation and signs a structured report. Critical findings page the facility at once.",
  },
  {
    title: "Pay",
    body: "The facility accepts the report and the specialist is paid instantly on Stellar, wherever they live.",
  },
];

const portals = [
  { href: "/facility", label: "Facility portal" },
  { href: "/reader", label: "Reader workstation" },
  { href: "/verify", label: "Verifier console" },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-wide text-teal-700">
        ScanBridge · {publicEnv.NEXT_PUBLIC_STELLAR_NETWORK}
      </p>
      <h1 className="mt-3 text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
        Every scan read by a specialist, wherever they are.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-600">
        Hospitals own the machines. Specialists are scarce. ScanBridge connects facilities to
        verified specialists anywhere in the world, with escrow and instant payouts on Stellar.
      </p>

      <nav className="mt-8 flex flex-wrap gap-3">
        {portals.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            {p.label}
          </Link>
        ))}
      </nav>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold">How it works</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-lg border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-teal-700">Step {i + 1}</p>
              <p className="mt-1 font-semibold">{s.title}</p>
              <p className="mt-2 text-sm text-slate-600">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold">What gets read</h2>
        <div className="mt-6">
          <ModalityList />
        </div>
      </section>

      <section className="mt-16 rounded-lg border border-teal-200 bg-teal-50 p-6">
        <h2 className="text-lg font-semibold text-teal-900">Funds are safe even if we disappear</h2>
        <p className="mt-2 text-sm text-teal-900">
          Every deadline on the escrow contract can be triggered by anyone. If the platform ever
          goes offline, facilities can still recover unclaimed funds and specialists can still be
          paid.
        </p>
      </section>
    </main>
  );
}
