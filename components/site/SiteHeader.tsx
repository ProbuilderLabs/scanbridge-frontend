"use client";

import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { Logo } from "@/components/ui/Logo";
import { useI18n } from "@/lib/i18n";

export function SiteHeader() {
  const { t } = useI18n();
  const links = [
    { href: "/#how", label: t("nav.howItWorks") },
    { href: "/#escrow", label: t("nav.escrow") },
    { href: "/#reads", label: t("nav.whatGetsRead") },
  ];

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-8">
        <Logo />
        <nav aria-label="Main" className="flex flex-wrap items-center gap-5 text-[15px]">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-slate-700 hover:text-slate-900">
              {l.label}
            </Link>
          ))}
          <LanguageSwitcher />
          <ButtonLink href="/sign-in" variant="dark">
            {t("nav.signIn")}
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}
