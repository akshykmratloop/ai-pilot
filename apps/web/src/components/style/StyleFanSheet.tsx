"use client";

import {
  STYLE_GROUPS,
  STYLE_CATALOG,
  stylesInGroup,
  type StyleChoice,
  type StyleGroup,
  type StyleId,
} from "@aipilot/protocol";
import { useEffect, useRef } from "react";
import { useLang, useStrings } from "@/lib/i18n";
import { StyleOption } from "./StyleOption";

export interface StyleFanSheetProps {
  open: boolean;
  value: StyleChoice;
  /** Which group to show first; the sheet still lists all seven. */
  group: StyleGroup | null;
  onPick: (value: StyleChoice) => void;
  onClose: () => void;
}

/**
 * All 35 styles, grouped, in a native modal `<dialog>`.
 *
 * Native rather than hand-rolled because the platform already solves the three things an overlay
 * gets wrong: focus containment, Escape, and — the one that decided it — the TOP LAYER. The app
 * shell is `height: 100dvh; overflow: hidden` with exactly one scroll region, so an absolutely
 * positioned panel anchored inside it is clipped by the shell. A dialog in the top layer escapes
 * that without a portal root.
 *
 * `closedby="any"` gives light dismiss (click outside) natively. Browsers that do not know the
 * attribute fall back to `"closerequest"` — Escape only — so the backdrop click is also wired by
 * hand below. Chrome and Edge are the targets (decision L3) and both support the dialog element;
 * `closedby` is newer, hence both paths.
 */
export function StyleFanSheet({ open, value, group, onPick, onClose }: StyleFanSheetProps) {
  const copy = useStrings().launcher;
  const lang = useLang();
  const ref = useRef<HTMLDialogElement>(null);

  /**
   * React's `open` prop and `showModal()` must never both own this. Rendering `open` puts the
   * dialog in the NON-modal state — no top layer, no focus trap — and a later `showModal()` on an
   * already-open dialog throws `InvalidStateError`. So the attribute is never rendered and the
   * imperative calls are the only driver.
   */
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.hasAttribute("open")) dialog.showModal?.();
    if (!open && dialog.hasAttribute("open")) dialog.close?.();
  }, [open]);

  /**
   * Light dismiss is asked for here, in an effect, rather than as a JSX prop: React's JSX types
   * carry no `closedBy`, so `<dialog closedBy="any">` would need a cast, while the DOM property is
   * typed by `lib.dom` (TS 6) and needs none.
   *
   * A browser that does not implement it ignores the assignment, and per the spec a `showModal()`
   * dialog with no valid `closedby` behaves as `"closerequest"` — Escape only. That is the case the
   * backdrop handler below covers, which is why both exist.
   */
  /**
   * The backdrop click is a NATIVE listener, not an `onClick` prop, and the distinction is not
   * cosmetic: a click handler on a `<dialog>` in JSX is a handler on a non-interactive element,
   * which is a real a11y smell in the general case (a mouse-only affordance with no keyboard twin)
   * and which react-doctor rightly flags. Here the keyboard path exists twice over — Escape, and
   * the explicit close button below — so the rule's premise does not hold, and the honest fix is
   * to stop asking React to treat the dialog as clickable rather than to silence the rule.
   *
   * The docblock above rejects a listener-in-an-effect, and that reasoning is about `onClose`: it
   * is a fresh closure on every render, so a subscription would have to re-run every render. This
   * listener closes over `dialog` alone, so it mounts once and never re-subscribes.
   */
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.closedBy = "any";
    /* A click whose target is the dialog itself landed on the backdrop, not on any child. */
    const dismiss = (event: Event) => {
      if (event.target === dialog) dialog.close?.();
    };
    dialog.addEventListener("click", dismiss);
    return () => dialog.removeEventListener("click", dismiss);
  }, []);

  const ordered: readonly StyleGroup[] = group
    ? [group, ...STYLE_GROUPS.filter((name) => name !== group)]
    : STYLE_GROUPS;

  return (
    <dialog
      ref={ref}
      aria-labelledby="style-fan-title"
      // Escape and light dismiss close the element without going through any handler of ours, so
      // the parent's state follows the element's own `close` event rather than the click that
      // caused it. React types `close` as a synthetic event, so this needs no manual listener —
      // and a listener added in an effect would re-subscribe on every render, since `onClose` is a
      // fresh closure each time.
      onClose={onClose}
      className="max-h-[85dvh] w-[min(40rem,92vw)] rounded-2xl border border-border bg-surface p-0 text-text backdrop:bg-ink/40"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <h2 id="style-fan-title" className="text-lg font-semibold">
            {copy.styleLabel}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close?.()}
            className="min-h-11 cursor-pointer rounded-pill border border-border px-4 text-sm font-semibold hover:border-brand hover:bg-surface-2"
          >
            {copy.styleClose}
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto overscroll-contain px-5 py-4">
          <StyleOption
            id="auto"
            title={copy.styleAuto}
            hint={copy.styleAutoHint}
            selected={value === "auto"}
            onPick={() => onPick("auto")}
          />
          {ordered.map((name) => (
            <section key={name} className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                {copy.styleGroups[name] ?? name}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {stylesInGroup(name).map((style) => (
                  <StyleOption
                    key={style.id}
                    id={style.id}
                    title={style.label[lang]}
                    // Every note, not only the dishonest ones: four honest styles carry a real
                    // caveat and E5 asks for both surfaced.
                    note={STYLE_CATALOG[style.id as StyleId]?.note?.[lang]}
                    noteLabel={copy.styleNoteLabel}
                    honesty={style.honesty}
                    selected={value === style.id}
                    onPick={() => onPick(style.id)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}
