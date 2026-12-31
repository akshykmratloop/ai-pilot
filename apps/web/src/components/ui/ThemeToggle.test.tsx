import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { THEME_STORAGE_KEY, setThemePreference } from "./theme";
import { ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  beforeEach(() => {
    setThemePreference("system");
    localStorage.clear();
  });
  afterEach(cleanup);

  it("cycles system → light → dark → system and persists the explicit choices", () => {
    render(<ThemeToggle />);
    const root = document.documentElement;
    const button = screen.getByRole("button", { name: /Theme: system/ });

    fireEvent.click(button);
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(screen.getByRole("button", { name: /Theme: light/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button"));
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    fireEvent.click(screen.getByRole("button"));
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(screen.getByRole("button", { name: /Theme: system/ })).toBeInTheDocument();
  });

  it("reflects a preference applied before mount (e.g. by the inline head script)", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    render(<ThemeToggle />);
    expect(screen.getByRole("button", { name: /Theme: dark/ })).toBeInTheDocument();
  });
});
