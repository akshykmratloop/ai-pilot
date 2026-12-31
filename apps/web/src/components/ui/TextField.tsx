import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "./cx";

export type TextFieldSize = "md" | "lg";

export interface TextFieldProps extends Omit<ComponentPropsWithRef<"input">, "size"> {
  /** Always rendered; use `hideLabel` to keep it for screen readers only. */
  label: string;
  hideLabel?: boolean;
  /** Short helper text under the field. */
  hint?: string;
  /** Inline error; when set the field is `aria-invalid` and the message is announced. */
  error?: string | null;
  size?: TextFieldSize;
  /** Slot inside the field's right edge (counter, icon). */
  trailing?: ReactNode;
}

const SIZE: Record<TextFieldSize, string> = {
  md: "min-h-12 px-4 text-base",
  lg: "min-h-14 px-6 text-lg sm:text-xl",
};

export function TextField({
  label,
  hideLabel = false,
  hint,
  error,
  size = "md",
  trailing,
  className,
  id: idProp,
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // The hint is hidden while an error shows, so only reference ids that are actually rendered.
  const describedBy = [hint && !error ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cx("flex flex-col gap-2", className)}>
      <label
        htmlFor={id}
        className={cx("font-display text-lg font-semibold text-text", hideLabel && "sr-only")}
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cx(
            "w-full rounded-lg border-2 bg-surface text-text placeholder:text-text-dim/80",
            "transition-colors duration-150 focus:border-brand",
            error ? "border-danger" : "border-border",
            trailing ? "pr-16" : null,
            SIZE[size],
          )}
          {...rest}
        />
        {trailing && (
          <div className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-text-dim">
            {trailing}
          </div>
        )}
      </div>
      {hint && !error && (
        <p id={hintId} className="text-sm text-text-dim">
          {hint}
        </p>
      )}
      <p
        id={errorId}
        role="alert"
        aria-live="polite"
        className={cx("text-sm font-semibold text-danger", !error && "sr-only")}
      >
        {error}
      </p>
    </div>
  );
}
