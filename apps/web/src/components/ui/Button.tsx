import type { ComponentPropsWithRef, ReactNode } from "react";
import { buttonClassName, type ButtonSize, type ButtonVariant } from "./buttonStyles";
import { SpinnerIcon } from "./icons";

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  /** Visual weight. `primary` is the one main action on a screen. */
  variant?: ButtonVariant;
  /** All sizes keep a >= 44px tap target. */
  size?: ButtonSize;
  /** Shows a spinner, sets `aria-busy` and blocks clicks while keeping the label readable. */
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export function Button({
  variant,
  size,
  loading = false,
  fullWidth,
  leadingIcon,
  trailingIcon,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      className={buttonClassName({ variant, size, fullWidth, className })}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-disabled={isDisabled || undefined}
      {...rest}
    >
      {loading ? (
        <SpinnerIcon className="size-[1.25em] shrink-0 animate-spin" />
      ) : (
        leadingIcon && <span className="shrink-0 text-[1.25em] leading-none">{leadingIcon}</span>
      )}
      <span>{children}</span>
      {trailingIcon && !loading && (
        <span className="shrink-0 text-[1.25em] leading-none">{trailingIcon}</span>
      )}
    </button>
  );
}
