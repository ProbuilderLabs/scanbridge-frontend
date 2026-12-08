"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

export type Locale = "en" | "fr";

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_STORAGE_KEY = "scanbridge.locale";

export type MessageCatalog = typeof en;

const CATALOGS: Record<Locale, MessageCatalog> = { en, fr };

type Join<K, P> = K extends string ? (P extends string ? `${K}.${P}` : never) : never;

type LeafPaths<T> = {
  [K in keyof T]: T[K] extends Record<string, unknown>
    ? Join<K & string, LeafPaths<T[K]>>
    : K & string;
}[keyof T];

export type MessageKey = LeafPaths<MessageCatalog>;

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "fr";
}

export function detectBrowserLocale(language?: string | null): Locale {
  if (!language) return DEFAULT_LOCALE;
  return language.toLowerCase().startsWith("fr") ? "fr" : DEFAULT_LOCALE;
}

export function resolveInitialLocale(
  storage?: Pick<Storage, "getItem"> | null,
  browserLanguage?: string | null,
): Locale {
  try {
    const saved = storage?.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // Storage access can fail in restricted browser contexts.
  }
  return detectBrowserLocale(browserLanguage);
}

function lookup(catalog: Record<string, unknown>, key: string): string | undefined {
  let cursor: unknown = catalog;
  for (const segment of key.split(".")) {
    if (!cursor || typeof cursor !== "object" || !(segment in cursor)) {
      return undefined;
    }
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return typeof cursor === "string" ? cursor : undefined;
}

export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const template =
    lookup(CATALOGS[locale] as unknown as Record<string, unknown>, key) ??
    lookup(CATALOGS[DEFAULT_LOCALE] as unknown as Record<string, unknown>, key) ??
    key;

  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
    name in vars ? String(vars[name]) : `{${name}}`,
  );
}

export interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const defaultValue: I18nContextValue = {
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  t: (key, vars) => translate(DEFAULT_LOCALE, key, vars),
};

const I18nContext = createContext<I18nContextValue>(defaultValue);

export function I18nProvider({ children }: { children: ReactNode }) {
  // Always start in English on SSR and first paint so English users see zero flicker.
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    const detected = resolveInitialLocale(
      typeof window !== "undefined" ? window.localStorage : null,
      typeof navigator !== "undefined" ? navigator.language : null,
    );
    if (detected !== DEFAULT_LOCALE) {
      setLocaleState(detected);
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = detected;
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota or private-mode errors.
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  }, []);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  );

  const value = useMemo<I18nContextValue>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
