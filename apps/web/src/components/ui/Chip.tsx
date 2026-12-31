import type { ComponentPropsWithRef } from "react";
import { cx } from "./cx";

export interface ChipProps extends ComponentPropsWithRef<"button"> {
  /** When provided the chip is a toggle and exposes `aria-pressed`. */
  selected?: boolean;
}

/** A pill-shaped action (example topics, quick replies). 44px tall for easy tapping. */
export function Chip({ selected, className, children, type = "button", ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border px-4 text-sm",
        "font-semibold transition-colors duration-150 active:scale-[0.98] motion-reduce:active:scale-100",
        selected
          ? "border-brand bg-brand text-brand-contrast"
          : "border-border bg-surface text-text hover:border-brand hover:bg-surface-2",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
