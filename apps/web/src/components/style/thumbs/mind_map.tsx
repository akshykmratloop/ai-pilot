import type { StyleThumbProps } from "./types";

/** mind_map — see `STYLE_CATALOG.mind_map.direction` for the look this stands for. */
export function MindMapThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle cx="48" cy="30" r="9" fill="var(--accent-1)" />
      <path
        d="M48 21 V10 M48 39 v11 M39 30 H18 M57 30 h21"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <circle cx="14" cy="30" r="4" fill="var(--accent-2)" />
      <circle cx="82" cy="30" r="4" fill="var(--accent-3)" />
      <circle cx="48" cy="7" r="4" fill="var(--accent-4)" />
      <circle cx="48" cy="53" r="4" fill="var(--chalk-dim)" />
    </svg>
  );
}
