import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Logo } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-slate-900">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <Card className="p-6 text-center sm:p-8">
          <p className="font-mono text-sm font-semibold text-teal-700">404</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Page not found</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
            The link may be broken or the page may have moved.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/" variant="primary">
              Go home
            </ButtonLink>
          </div>
        </Card>
      </div>
    </main>
  );
}
