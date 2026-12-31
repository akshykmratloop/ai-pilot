"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { cx } from "./cx";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Small secondary line (e.g. an age range). Part of the option's accessible name. */
  description?: string;
}

export interface SegmentedControlProps<T extends string> {
  /** Group label; visible unless `hideLabel`. */
  label: string;
  hideLabel?: boolean;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

const NEXT_KEYS = new Set(["ArrowRight", "ArrowDown"]);
const PREV_KEYS = new Set(["ArrowLeft", "ArrowUp"]);

/**
 * Radio-group semantics with a roving tab stop: Tab lands on the checked option, arrow keys move
 * selection (wrapping), Home/End jump to the ends. Selection follows focus, like native radios.
 */
export function SegmentedControl<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  const labelId = useId();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  function select(index: number) {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    buttons.current[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1;
    let target: number | null = null;
    if (NEXT_KEYS.has(event.key)) target = index === last ? 0 : index + 1;
    else if (PREV_KEYS.has(event.key)) target = index === 0 ? last : index - 1;
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = last;
    if (target === null) return;
    event.preventDefault();
    select(target);
  }

  return (
    <div className={cx("flex flex-col gap-2", className)}>
      <span
        id={labelId}
        className={cx("font-display text-lg font-semibold text-text", hideLabel && "sr-only")}
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {options.map((option, index) => {
          const checked = option.value === value;
          return (
            <button
              key={option.value}
              ref={(node) => {
                buttons.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cx(
                "flex min-h-12 cursor-pointer flex-col items-start justify-center rounded-lg border-2 px-4 py-2",
                "text-left transition-colors duration-150",
                checked
                  ? "border-brand bg-brand text-brand-contrast"
                  : "border-border bg-surface text-text hover:border-brand hover:bg-surface-2",
              )}
            >
              <span className="font-display text-base font-semibold leading-tight">
                {option.label}
              </span>
              {/* The space keeps the accessible name readable: "Primary Ages 8–11". */}
              {option.description && " "}
              {option.description && (
                <span
                  className={cx(
                    "text-xs font-semibold",
                    checked ? "text-brand-contrast/85" : "text-text-dim",
                  )}
                >
                  {option.description}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
