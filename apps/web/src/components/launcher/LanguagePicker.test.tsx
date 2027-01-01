import { CATALOG, LANGUAGES } from "@aipilot/protocol";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LANG_COOKIE, LangProvider } from "@/lib/i18n";
import { LanguagePicker } from "./LanguagePicker";
import { TrustLine } from "./TrustLine";

afterEach(cleanup);

beforeEach(() => {
  // jsdom keeps cookies between tests within a file.
  document.cookie = `${LANG_COOKIE}=;max-age=0;path=/`;
  document.documentElement.removeAttribute("dir");
  document.documentElement.setAttribute("lang", "en");
});

function renderPicker(initial: "en" | "hi" = "en") {
  return render(
    <LangProvider lang={initial}>
      <LanguagePicker />
      <TrustLine />
    </LangProvider>,
  );
}

describe("LanguagePicker", () => {
  it("names each language in itself", () => {
    renderPicker();
    expect(screen.getByRole("radio", { name: LANGUAGES.en.nativeName })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: LANGUAGES.hi.nativeName })).toBeInTheDocument();
  });

  it("shows the current language as the selected option", () => {
    renderPicker("hi");
    expect(screen.getByRole("radio", { name: LANGUAGES.hi.nativeName })).toBeChecked();
  });

  /** The reason the provider holds state instead of navigating: the copy changes in place. */
  it("switches the copy beside it without a navigation", () => {
    renderPicker();
    expect(screen.getByText(CATALOG.en.launcher.trustLead)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: LANGUAGES.hi.nativeName }));

    expect(screen.getByText(CATALOG.hi.launcher.trustLead)).toBeInTheDocument();
    expect(screen.queryByText(CATALOG.en.launcher.trustLead)).not.toBeInTheDocument();
  });

  it("writes the choice to the cookie and to <html>", () => {
    renderPicker();
    fireEvent.click(screen.getByRole("radio", { name: LANGUAGES.hi.nativeName }));

    expect(document.cookie).toContain(`${LANG_COOKIE}=hi`);
    // `hi-IN`, not `hi`: the document tag and the language code are different fields on purpose
    // (`language.ts`), and this is the one that has to reach the attribute.
    expect(document.documentElement.getAttribute("lang")).toBe(LANGUAGES.hi.htmlLang);
    expect(document.documentElement.getAttribute("dir")).toBe("ltr");
  });
});
