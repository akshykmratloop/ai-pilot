import type { ComponentPropsWithRef } from "react";
import { cx } from "./cx";

export type IconButtonVariant = "secondary" | "ghost";
export type IconButtonSize = "md" | "lg";

export interface IconButtonProps extends ComponentPropsWithRef<"button"> {
  /** Required: icon-only controls must have an accessible name. */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  /** Marks a toggle button's state (`aria-pressed`). */
  pressed?: boolean;
}

const SIZE: Record<IconButtonSize, string> = {
  md: "size-11 text-xl",
  lg: "size-12 text-2xl",
};

const VARIANT: Record<IconButtonVariant, string> = {
  secondary: "bg-surface border border-border hover:bg-surface-2",
  ghost: "bg-transparent hover:bg-surface-2",
};

export function IconButton({
  label,
  variant = "ghost",
  size = "md",
  pressed,
  className,
  children,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cx(
        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-pill text-text",
        "transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60",
        SIZE[size],
        VARIANT[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
