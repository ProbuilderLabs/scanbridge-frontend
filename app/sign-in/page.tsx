import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInAside } from "@/components/auth/SignInAside";
import { SignInPage } from "./SignInPage";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <div className="flex min-h-screen flex-wrap">
      <SignInAside />
      <main className="flex min-w-0 flex-[999_1_560px] items-center justify-center px-6 py-14">
        <Suspense>
          <SignInPage />
        </Suspense>
      </main>
    </div>
  );
}
