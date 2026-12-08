import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { I18nProvider, LOCALE_STORAGE_KEY, useI18n } from "@/lib/i18n";
import { LanguageSwitcher } from "./LanguageSwitcher";

function Probe() {
  const { t } = useI18n();
  return (
    <div>
      <LanguageSwitcher />
      <p data-testid="probe">{t("nav.signIn")}</p>
    </div>
  );
}

describe("LanguageSwitcher", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = "en";
  });

  afterEach(() => {
    cleanup();
  });

  it("defaults to English, switches to French, and remembers the choice", () => {
    const { unmount } = render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );

    expect(screen.getByTestId("probe").textContent).toBe("Sign in");
    const frBtn = screen.getByRole("button", { name: "FR" });
    fireEvent.click(frBtn);

    expect(screen.getByTestId("probe").textContent).toBe("Connexion");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");

    unmount();

    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId("probe").textContent).toBe("Connexion");
  });
});
