"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Logo } from "@/components/ui/Logo";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-slate-900">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <Card className="p-6 text-center sm:p-8">
          <p className="font-mono text-sm font-semibold text-red-700">Error</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Something went wrong</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
            We hit an unexpected problem loading this page. You can try again or return home.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={() => reset()}>
              Try again
            </Button>
            <ButtonLink href="/" variant="secondary">
              Go home
            </ButtonLink>
          </div>
        </Card>
      </div>
    </main>
  );
}
