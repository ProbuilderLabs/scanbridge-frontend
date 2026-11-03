import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/ui/Logo";
import { network } from "@/lib/network";
import { SignInPage } from "./SignInPage";

export const metadata: Metadata = { title: "Sign in" };

const points = [
  "Facilities see their cases, uploads and budget.",
  "Specialists see their offers, workstation and payouts.",
  "What you can do comes from your verified record onchain.",
];

export default function Page() {
  return (
    <div className="flex min-h-screen flex-wrap">
      <aside className="flex min-w-0 flex-[1_1_420px] flex-col justify-between gap-12 bg-slate-900 p-8 text-slate-50 sm:p-14">
        <Logo dark />
        <div className="max-w-[460px]">
          <h2 className="text-[40px] leading-[1.1] font-bold tracking-tight">
            Your wallet is your login.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-slate-300">
            No password to forget. You sign a one time message that proves the account is yours. It
            cannot move funds and it expires in five minutes.
          </p>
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
        <p className="font-mono text-[13px] text-slate-400">Network: Stellar {network.name}</p>
      </aside>
      <main className="flex min-w-0 flex-[999_1_560px] items-center justify-center px-6 py-14">
        <Suspense>
          <SignInPage />
        </Suspense>
      </main>
    </div>
  );
}
