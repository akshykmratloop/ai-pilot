import { CATALOG, STYLE_CATALOG } from "@aipilot/protocol";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { boardItem } from "@/test/board.testkit";
import { LangProvider } from "@/lib/i18n";
import { StyleSwitch } from "./StyleSwitch";

afterEach(cleanup);

const COPY = CATALOG.en.classroom;

function renderSwitch(
  item: ReturnType<typeof boardItem> | null,
  { busy = false, onChange = vi.fn() } = {},
) {
  render(
    <LangProvider lang="en">
      <StyleSwitch item={item} onChange={onChange} busy={busy} />
    </LangProvider>,
  );
  const shown = busy ? COPY.styleSwitchBusy : item ? STYLE_CATALOG[item.style].label.en : "—";
  return {
    onChange,
    shown,
    control: screen.getByRole("button", { name: COPY.styleSwitchLabel(shown) }),
  };
}

describe("StyleSwitch", () => {
  /**
   * The control reads the ITEM, never `lesson.steps[i]`. After a restyle the stored step still
   * holds the planner's original pick, so a control reading the step would state a style the
   * board is not in — and then restyle from the wrong starting point.
   */
  it("names the style the picture on screen is actually in", () => {
    const { control } = renderSwitch(boardItem({ style: "doodle" }));
    expect(control).toHaveTextContent(STYLE_CATALOG.doodle.label.en);
  });

  it("says nothing when there is no picture yet, and cannot be pressed", () => {
    const { control } = renderSwitch(null);
    expect(control).toBeDisabled();
  });

  /** A second press mid-restyle would race the first, so the control closes while it works. */
  it("shows busy and refuses a second press while a restyle is running", () => {
    const { control } = renderSwitch(boardItem({ style: "doodle" }), { busy: true });
    expect(control).toBeDisabled();
    expect(control).toHaveTextContent(COPY.styleSwitchBusy);
  });

  it("opens the same fan the launcher uses, on the picture's own group", () => {
    const { control } = renderSwitch(boardItem({ style: "venn" }));
    fireEvent.click(control);

    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(dialog).toHaveAttribute("open");
    // The picture's group is read first, and the current style is shown as the chosen one.
    expect(dialog.querySelector('[data-style="venn"]')).toHaveAttribute("aria-pressed", "true");
    // The group headings come from the launcher's catalog, because the sheet is the launcher's.
    const headings = dialog.querySelectorAll("h3");
    expect(headings[0]?.textContent).toBe(CATALOG.en.launcher.styleGroups.diagram);
  });

  it("asks for the chosen style and closes", () => {
    const { control, onChange } = renderSwitch(boardItem({ style: "doodle" }));
    fireEvent.click(control);
    const dialog = screen.getByRole("dialog", { hidden: true });

    fireEvent.click(dialog.querySelector('[data-style="isometric"]')!);

    expect(onChange).toHaveBeenCalledWith("isometric");
    expect(dialog).not.toHaveAttribute("open");
  });

  /** Nothing to draw: a second call would spend a model call to produce the same picture. */
  it("does not spend a call when the style picked is the one already on the board", () => {
    const { control, onChange } = renderSwitch(boardItem({ style: "doodle" }));
    fireEvent.click(control);

    fireEvent.click(
      screen.getByRole("dialog", { hidden: true }).querySelector('[data-style="doodle"]')!,
    );

    expect(onChange).not.toHaveBeenCalled();
  });

  /**
   * The fan carries Auto because the launcher needs it, but "let Aria choose" is a lesson-level
   * choice — a single picture cannot be in it — so picking it here must do nothing rather than
   * send something the route would reject.
   */
  it("ignores Auto, which is a lesson choice and not a style", () => {
    const { control, onChange } = renderSwitch(boardItem({ style: "doodle" }));
    fireEvent.click(control);

    fireEvent.click(
      screen.getByRole("dialog", { hidden: true }).querySelector('[data-style="auto"]')!,
    );

    expect(onChange).not.toHaveBeenCalled();
  });

  it("reads the style's name in the class's language", () => {
    render(
      <LangProvider lang="hi">
        <StyleSwitch item={boardItem({ style: "doodle" })} onChange={vi.fn()} busy={false} />
      </LangProvider>,
    );
    expect(
      screen.getByRole("button", {
        name: CATALOG.hi.classroom.styleSwitchLabel(STYLE_CATALOG.doodle.label.hi),
      }),
    ).toHaveTextContent(STYLE_CATALOG.doodle.label.hi);
  });

  /**
   * WCAG 2.5.3 "Label in Name", Level A — the regression guard for a real defect.
   *
   * The control used to carry a fixed `aria-label` of "Drawing style" while showing the style's own
   * name, so the only name a sighted speech-control user can see ("Flat vector") addressed nothing.
   * axe rates that a serious `label-content-name-mismatch`, and the browser run in
   * `e2e/a11y.spec.ts` is what caught it: `design/a11y.test.tsx` never renders this screen, and the
   * token arithmetic cannot see it because no colour changed.
   *
   * Asserted over every branch, because the busy and empty states render different text and each
   * has to stay contained in the name.
   */
  it.each([
    ["a style", boardItem({ style: "doodle" }), false],
    ["the busy state", boardItem({ style: "doodle" }), true],
    ["no picture yet", null, false],
  ])("announces the text it shows (%s)", (_case, item, busy) => {
    const { control, shown } = renderSwitch(item, { busy });
    expect(control).toHaveTextContent(shown);
    expect(control.getAttribute("aria-label")).toContain(shown);
  });
});
