import type { Metadata } from "next";
import { Logo } from "@/components/ui/Logo";
import { network } from "@/lib/network";
import { RegisterPage } from "./RegisterPage";

export const metadata: Metadata = { title: "Set up a new account" };

const points = [
  "Tell us who you are.",
  "Sign one registration. It moves no funds.",
  "A verifier approves you, then you're in.",
];

export default function Page() {
  return (
    <div className="flex min-h-screen flex-wrap">
      <aside className="flex min-w-0 flex-[1_1_420px] flex-col justify-between gap-12 bg-slate-900 p-8 text-slate-50 sm:p-14">
        <Logo dark />
        <div className="max-w-[460px]">
          <h2 className="text-[40px] leading-[1.1] font-bold tracking-tight">Join the network.</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-slate-300">
            Your wallet registers itself with the ScanBridge registry. Names and licence numbers
            stay with ScanBridge; only a fingerprint of them goes onchain.
          </p>
          <ol className="mt-8 flex flex-col gap-3.5 text-[15px] text-slate-200">
            {points.map((p, i) => (
              <li key={p} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-teal-400 text-[13px] font-bold text-teal-950"
                >
                  {i + 1}
                </span>
                {p}
              </li>
            ))}
          </ol>
        </div>
        <p className="font-mono text-[13px] text-slate-400">Network: Stellar {network.name}</p>
      </aside>
      <main className="flex min-w-0 flex-[999_1_560px] items-center justify-center px-6 py-14">
        <RegisterPage />
      </main>
    </div>
  );
}
