import { LANGUAGES } from "@aipilot/protocol";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LangProvider } from "@/lib/i18n";
import { LanguageSwitch } from "./LanguageSwitch";

afterEach(cleanup);

describe("LanguageSwitch", () => {
  it("names each language in its own script", () => {
    render(<LanguageSwitch lang="en" onChange={vi.fn()} busy={false} />);
    expect(screen.getByRole("button", { name: LANGUAGES.hi.nativeName })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: LANGUAGES.en.nativeName })).toBeInTheDocument();
  });

  /**
   * It shows the CLASS's language, not the chrome's. During a switch the two disagree for as long
   * as the re-plan takes, and the control that says "you are being taught in Hindi" while the
   * lesson is still English would be lying about the thing it exists to report.
   */
  it("marks the class's language, not the interface's", () => {
    render(
      <LangProvider lang="hi">
        <LanguageSwitch lang="en" onChange={vi.fn()} busy={false} />
      </LangProvider>,
    );
    expect(screen.getByRole("button", { name: LANGUAGES.en.nativeName })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: LANGUAGES.hi.nativeName })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("asks for the other language when pressed", () => {
    const onChange = vi.fn();
    render(<LanguageSwitch lang="en" onChange={onChange} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: LANGUAGES.hi.nativeName }));
    expect(onChange).toHaveBeenCalledWith("hi");
  });

  it("cannot re-request the language the class is already in", () => {
    const onChange = vi.fn();
    render(<LanguageSwitch lang="en" onChange={onChange} busy={false} />);
    expect(screen.getByRole("button", { name: LANGUAGES.en.nativeName })).toBeDisabled();
  });

  /**
   * Pressing it twice would abandon the first replacement mid-plan: `changeLanguage` runs on the
   * lesson stream ref, so a second call aborts the first.
   */
  it("is inert while a replacement class is on its way", () => {
    const onChange = vi.fn();
    render(<LanguageSwitch lang="en" onChange={onChange} busy />);
    const hindi = screen.getByRole("button", { name: LANGUAGES.hi.nativeName });
    expect(hindi).toBeDisabled();
    fireEvent.click(hindi);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("labels itself as a group, in the interface language", () => {
    render(
      <LangProvider lang="hi">
        <LanguageSwitch lang="en" onChange={vi.fn()} busy={false} />
      </LangProvider>,
    );
    expect(screen.getByRole("group", { name: "कक्षा की भाषा" })).toBeInTheDocument();
  });
});
