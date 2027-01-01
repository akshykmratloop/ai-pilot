import {
  CATALOG,
  STYLE_CATALOG,
  STYLE_GROUPS,
  STYLE_IDS,
  stylesWithANote,
  type StyleChoice,
} from "@aipilot/protocol";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LangProvider } from "@/lib/i18n";
import { StylePicker } from "./StylePicker";

afterEach(cleanup);

const COPY = CATALOG.en.launcher;

function renderPicker(value: StyleChoice = "auto", onChange = vi.fn()) {
  const view = render(
    <LangProvider lang="en">
      <StylePicker value={value} onChange={onChange} />
    </LangProvider>,
  );
  return { ...view, onChange };
}

/** The seven sticks are the only way in, so every test that needs the fan starts here. */
function openFan(group: (typeof STYLE_GROUPS)[number] = "illustration"): HTMLElement {
  const label = COPY.styleGroupLabel(COPY.styleGroups[group] ?? group);
  fireEvent.click(screen.getByRole("button", { name: label }));
  return screen.getByRole("dialog", { hidden: true });
}

describe("StylePicker", () => {
  it("offers Auto and one stick per group, never 35 chips", () => {
    renderPicker();
    expect(screen.getByRole("button", { name: COPY.styleAuto })).toBeInTheDocument();
    for (const group of STYLE_GROUPS) {
      const label = COPY.styleGroupLabel(COPY.styleGroups[group] ?? group);
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    // The launcher itself shows 8 controls; the other 35 live behind them.
    expect(screen.getAllByRole("button")).toHaveLength(1 + STYLE_GROUPS.length);
  });

  /**
   * E1 is "all 35", and the picker only satisfies it if every one is actually reachable.
   * The fan lists all seven groups whichever stick opened it, so one open must expose 35 ids.
   */
  it("reaches all 35 styles through the sticks", () => {
    renderPicker();
    const dialog = openFan();
    const reachable = within(dialog)
      .getAllByRole("button", { hidden: true })
      .map((button) => button.getAttribute("data-style"))
      .filter((id): id is string => id !== null && id !== "auto");

    expect(new Set(reachable)).toEqual(new Set(STYLE_IDS));
    expect(reachable).toHaveLength(35);
  });

  /** Whichever stick was pressed, its own group is read first. */
  it("puts the pressed group first and still lists the rest", () => {
    renderPicker();
    const dialog = openFan("bonus");
    const headings = within(dialog)
      .getAllByRole("heading", { level: 3, hidden: true })
      .map((heading) => heading.textContent);

    expect(headings[0]).toBe(COPY.styleGroups.bonus);
    expect(headings).toHaveLength(STYLE_GROUPS.length);
  });

  /**
   * E5: eleven records carry a note, not the seven whose honesty is not "true". A child picking
   * `comic_strip` is told there are no characters, even though the style is honest about itself.
   */
  it("surfaces all eleven notes as readable text", () => {
    renderPicker();
    const dialog = openFan();
    const noted = stylesWithANote();

    expect(noted).toHaveLength(11);
    for (const style of noted) {
      expect(within(dialog).getByText(style.note!.en, { exact: false })).toBeInTheDocument();
    }
    // Eleven labels, so none of the eleven notes is shown as bare prose with no lead-in.
    expect(within(dialog).getAllByText(`${COPY.styleNoteLabel}:`)).toHaveLength(11);
  });

  /** The honesty badge is the second half of E5: the label says the word, not just a colour. */
  it("badges every style a browser cannot honestly do", () => {
    renderPicker();
    const dialog = openFan();
    const dishonest = STYLE_IDS.filter((id) => STYLE_CATALOG[id].honesty !== "true");

    expect(dishonest).toHaveLength(7);
    for (const id of dishonest) {
      const option = dialog.querySelector(`[data-style="${id}"]`);
      expect(option?.textContent).toContain(STYLE_CATALOG[id].honesty);
    }
    // And an honest style is not badged, or the badge would mean nothing.
    expect(dialog.querySelector('[data-style="flat_vector"]')?.textContent).not.toMatch(
      /partial|approximated/,
    );
  });

  it("reports the choice in words, not by colour alone", () => {
    const { rerender } = renderPicker();
    expect(screen.getByText(COPY.styleChosen(COPY.styleAuto))).toBeInTheDocument();

    rerender(
      <LangProvider lang="en">
        <StylePicker value="doodle" onChange={vi.fn()} />
      </LangProvider>,
    );
    expect(screen.getByText(COPY.styleChosen("Doodle"))).toBeInTheDocument();
  });

  it("passes a picked style up and closes the fan", () => {
    const { onChange } = renderPicker();
    const dialog = openFan();
    expect(dialog).toHaveAttribute("open");

    fireEvent.click(dialog.querySelector('[data-style="doodle"]')!);

    expect(onChange).toHaveBeenCalledWith("doodle");
    expect(dialog).not.toHaveAttribute("open");
  });

  it("takes Auto from the fan as well as from the chip", () => {
    const { onChange } = renderPicker("doodle");
    const dialog = openFan();

    fireEvent.click(dialog.querySelector('[data-style="auto"]')!);

    expect(onChange).toHaveBeenCalledWith("auto");
  });

  it("marks the current style as pressed inside the fan", () => {
    renderPicker("venn");
    const dialog = openFan("diagram");

    expect(dialog.querySelector('[data-style="venn"]')).toHaveAttribute("aria-pressed", "true");
    expect(dialog.querySelector('[data-style="doodle"]')).toHaveAttribute("aria-pressed", "false");
  });

  /** Keyboard users press the stick with Enter; React fires click for both. */
  it("opens from the keyboard", () => {
    renderPicker();
    const stick = screen.getByRole("button", {
      name: COPY.styleGroupLabel(COPY.styleGroups.animation ?? "animation"),
    });
    fireEvent.keyDown(stick, { key: "Enter" });
    fireEvent.click(stick);

    expect(screen.getByRole("dialog", { hidden: true })).toHaveAttribute("open");
  });

  /**
   * Escape and the backdrop both close the element without telling React, which is why the
   * component listens for `close` rather than trusting its own handlers. Closing the element
   * directly is exactly what the browser does on Escape, so this is that path.
   */
  it("stays closed after the element closes itself (Escape / light dismiss)", () => {
    renderPicker();
    const dialog = openFan();

    fireEvent(dialog, new Event("close"));
    (dialog as HTMLDialogElement).close();

    expect(dialog).not.toHaveAttribute("open");

    // And the parent's state really did follow: pressing the same stick opens it again.
    const reopened = openFan();
    expect(reopened).toHaveAttribute("open");
  });

  it("closes on a click that lands on the dialog itself, not on a child", () => {
    renderPicker();
    const dialog = openFan();

    fireEvent.click(within(dialog).getAllByRole("button", { hidden: true })[0]!.parentElement!);
    expect(dialog).toHaveAttribute("open");

    fireEvent.click(dialog);
    expect(dialog).not.toHaveAttribute("open");
  });

  it("closes from the Done button", () => {
    renderPicker();
    const dialog = openFan();

    fireEvent.click(within(dialog).getByRole("button", { name: COPY.styleClose, hidden: true }));
    expect(dialog).not.toHaveAttribute("open");
  });

  it("disables every stick while a class is starting", () => {
    render(
      <LangProvider lang="en">
        <StylePicker value="auto" onChange={vi.fn()} disabled />
      </LangProvider>,
    );
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
  });

  it("reads the catalog in Hindi when the class is Hindi", () => {
    render(
      <LangProvider lang="hi">
        <StylePicker value="auto" onChange={vi.fn()} />
      </LangProvider>,
    );
    const hindi = CATALOG.hi.launcher;
    expect(screen.getByText(hindi.styleChosen(hindi.styleAuto))).toBeInTheDocument();
  });
});
