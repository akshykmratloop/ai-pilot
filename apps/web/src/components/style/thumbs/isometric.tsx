import type { StyleThumbProps } from "./types";

/** isometric — see `STYLE_CATALOG.isometric.direction` for the look this stands for. */
export function IsometricThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M48 12 l26 14 l-26 14 l-26 -14 z" fill="var(--accent-2)" />
      <path d="M22 26 l26 14 v16 l-26 -14 z" fill="var(--accent-3)" />
      <path d="M74 26 l-26 14 v16 l26 -14 z" fill="var(--chalk-dim)" />
    </svg>
  );
}
