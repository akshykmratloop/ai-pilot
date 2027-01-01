import type { StyleThumbProps } from "./types";

/** exploded_3d — see `STYLE_CATALOG.exploded_3d.direction` for the look this stands for. */
export function Exploded3dThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M48 8 l22 9 l-22 9 l-22 -9 z" fill="var(--accent-1)" />
      <path d="M48 24 l22 9 l-22 9 l-22 -9 z" fill="var(--accent-2)" />
      <path d="M48 40 l22 9 l-22 9 l-22 -9 z" fill="var(--accent-3)" />
      <path
        d="M48 17 v7 M48 33 v7"
        stroke="var(--chalk)"
        stroke-width="1.2"
        stroke-dasharray="2 2"
      />
    </svg>
  );
}
