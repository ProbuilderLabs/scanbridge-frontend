// @vitest-environment node
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";
import {
  DEFAULT_LOCALE,
  detectBrowserLocale,
  LOCALE_STORAGE_KEY,
  resolveInitialLocale,
  translate,
} from "./index";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(out, flattenKeys(value as Record<string, unknown>, path));
    } else if (typeof value === "string") {
      out[path] = value;
    }
  }
  return out;
}

function extractPlaceholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "").sort();
}

describe("i18n message catalog parity (en <-> fr)", () => {
  const enFlat = flattenKeys(en as unknown as Record<string, unknown>);
  const frFlat = flattenKeys(fr as unknown as Record<string, unknown>);

  it("includes every English key in French with a non-empty translation", () => {
    const missingInFr = Object.keys(enFlat).filter((k) => !(k in frFlat) || !frFlat[k]?.trim());
    expect(missingInFr).toEqual([]);
  });

  it("has no orphan French keys missing from English", () => {
    const extraInFr = Object.keys(frFlat).filter((k) => !(k in enFlat));
    expect(extraInFr).toEqual([]);
  });

  it("preserves identical interpolation placeholders between English and French", () => {
    for (const [key, enVal] of Object.entries(enFlat)) {
      const frVal = frFlat[key] ?? "";
      expect(extractPlaceholders(frVal), `placeholder mismatch at ${key}`).toEqual(
        extractPlaceholders(enVal),
      );
    }
  });
});

describe("locale detection, persistence, and translation", () => {
  it("defaults to English and detects Francophone browser locales", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    expect(detectBrowserLocale("en-US")).toBe("en");
    expect(detectBrowserLocale("fr")).toBe("fr");
    expect(detectBrowserLocale("fr-SN")).toBe("fr");
    expect(detectBrowserLocale("fr-CI")).toBe("fr");
    expect(detectBrowserLocale(undefined)).toBe("en");
  });

  it("prefers saved locale over browser language", () => {
    const savedEn = { getItem: (k: string) => (k === LOCALE_STORAGE_KEY ? "en" : null) };
    const savedFr = { getItem: (k: string) => (k === LOCALE_STORAGE_KEY ? "fr" : null) };
    expect(resolveInitialLocale(savedEn, "fr-FR")).toBe("en");
    expect(resolveInitialLocale(savedFr, "en-US")).toBe("fr");
    expect(resolveInitialLocale(null, "fr-CM")).toBe("fr");
  });

  it("translates and interpolates variables in both English and French", () => {
    expect(translate("en", "landing.eyebrow", { network: "Testnet" })).toBe(
      "Testnet · open source",
    );
    expect(translate("fr", "signIn.networkLabel", { network: "Testnet" })).toBe(
      "Réseau : Stellar Testnet",
    );
    expect(translate("fr", "facility.caseDetail.opened", { id: 7, when: "12:00" })).toBe(
      "Dossier n°7 · ouvert le 12:00",
    );
  });
});
