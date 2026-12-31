import { cx } from "./cx";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-pill font-display font-semibold " +
  "whitespace-nowrap select-none cursor-pointer transition-[background-color,color,transform] " +
  "duration-150 active:scale-[0.98] motion-reduce:active:scale-100 " +
  "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-brand text-brand-contrast hover:bg-brand/90 shadow-soft",
  secondary: "bg-surface text-text border border-border hover:bg-surface-2",
  ghost: "bg-transparent text-text hover:bg-surface-2",
};

/** Every size is at least 44px tall — a comfortable tap target for small hands. */
const SIZE: Record<ButtonSize, string> = {
  sm: "min-h-11 px-4 text-sm",
  md: "min-h-12 px-6 text-base",
  lg: "min-h-14 px-8 text-lg",
};

export function buttonClassName({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: ButtonStyleOptions): string {
  return cx(BASE, VARIANT[variant], SIZE[size], fullWidth && "w-full", className);
}
