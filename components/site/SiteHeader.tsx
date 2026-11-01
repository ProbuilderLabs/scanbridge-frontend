import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/#escrow", label: "Escrow" },
  { href: "/#reads", label: "What gets read" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-8">
        <Logo />
        <nav aria-label="Main" className="flex flex-wrap items-center gap-6 text-[15px]">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-slate-700 hover:text-slate-900">
              {l.label}
            </Link>
          ))}
          <ButtonLink href="/sign-in" variant="dark">
            Sign in
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}
