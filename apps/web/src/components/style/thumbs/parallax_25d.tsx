import type { StyleThumbProps } from "./types";

/** parallax_25d — see `STYLE_CATALOG.parallax_25d.direction` for the look this stands for. */
export function Parallax25dThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M6 48 q20 -22 42 -6 q22 16 42 -10 v22 H6 z" fill="var(--chalk-dim)" opacity="0.5" />
      <path d="M6 52 q22 -14 44 -2 q22 12 40 -6 v12 H6 z" fill="var(--accent-3)" opacity="0.8" />
      <circle cx="70" cy="18" r="7" fill="var(--accent-1)" />
    </svg>
  );
}
