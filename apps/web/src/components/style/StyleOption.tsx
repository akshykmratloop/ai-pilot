import type { Honesty } from "@aipilot/protocol";
import { cx } from "@/components/ui/cx";

export interface StyleOptionProps {
  id: string;
  title: string;
  hint?: string;
  note?: string | undefined;
  noteLabel?: string;
  honesty?: Honesty;
  selected: boolean;
  onPick: () => void;
}

/**
 * One choice in the fan.
 *
 * `aria-pressed` rather than a radio: the fan is a grid of toggles inside a dialog, and a radio
 * group would need a single roving tabindex across seven sections — which is worse for a keyboard
 * user here than letting every option be tabbable.
 *
 * The note is shown as ordinary text, never a tooltip or a title attribute: on the path that
 * matters it tells a child that what they are about to pick is an approximation, and a caveat
 * only a mouse user can discover is not a caveat (E5).
 */
export function StyleOption({
  id,
  title,
  hint,
  note,
  noteLabel,
  honesty,
  selected,
  onPick,
}: StyleOptionProps) {
  const approximate = honesty !== undefined && honesty !== "true";
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-style={id}
      onClick={onPick}
      className={cx(
        "flex min-h-11 cursor-pointer flex-col items-start gap-1 rounded-lg border p-3 text-left",
        "transition-colors duration-150 active:scale-[0.99] motion-reduce:active:scale-100",
        selected
          ? "border-brand bg-brand/10 ring-1 ring-brand"
          : "border-border bg-surface hover:border-brand hover:bg-surface-2",
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        {approximate ? (
          <span className="rounded-pill border border-border px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-text-muted uppercase">
            {honesty}
          </span>
        ) : null}
      </span>
      {hint ? <span className="text-xs text-text-muted">{hint}</span> : null}
      {note ? (
        <span className="text-xs text-text-muted">
          <span className="font-semibold">{noteLabel}: </span>
          {note}
        </span>
      ) : null}
    </button>
  );
}
