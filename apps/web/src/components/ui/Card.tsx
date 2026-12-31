import type { ComponentPropsWithoutRef, ElementType } from "react";
import { cx } from "./cx";

export type CardTone = "surface" | "board";
export type CardPadding = "none" | "sm" | "md" | "lg";

export type CardProps<T extends ElementType = "div"> = {
  /** Element to render (`section`, `article`, `li`...). Defaults to `div`. */
  as?: T;
  /** `board` is the always-dark chalkboard surface. */
  tone?: CardTone;
  padding?: CardPadding;
} & Omit<ComponentPropsWithoutRef<T>, "as">;

const TONE: Record<CardTone, string> = {
  surface: "bg-surface text-text border border-border shadow-soft",
  board: "bg-board text-chalk border-4 border-board-frame shadow-lift",
};

const PADDING: Record<CardPadding, string> = {
  none: "",
  sm: "p-4",
  md: "p-4 sm:p-6",
  lg: "p-6 sm:p-8 lg:p-12",
};

export function Card<T extends ElementType = "div">({
  as,
  tone = "surface",
  padding = "md",
  className,
  ...rest
}: CardProps<T>) {
  const Component: ElementType = as ?? "div";
  return (
    <Component className={cx("rounded-xl", TONE[tone], PADDING[padding], className)} {...rest} />
  );
}
