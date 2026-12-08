"use client";

import { cx } from "@/lib/cx";
import { type Locale, useI18n } from "@/lib/i18n";

const OPTIONS: { code: Locale; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "fr", label: "FR" },
];

export function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <fieldset
      aria-label={t("nav.language")}
      className={cx(
        "inline-flex items-center rounded-lg border p-0.5 text-xs font-semibold",
        dark ? "border-night-line bg-night" : "border-slate-200 bg-slate-50",
      )}
    >
      {OPTIONS.map((opt) => {
        const active = locale === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            aria-pressed={active}
            onClick={() => setLocale(opt.code)}
            className={cx(
              "min-h-8 rounded-md px-2.5 transition-colors",
              dark
                ? active
                  ? "bg-night-hover text-slate-50"
                  : "text-slate-400 hover:text-slate-200"
                : active
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </fieldset>
  );
}
