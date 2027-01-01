import type { StyleThumbProps } from "./types";

/** data_viz — see `STYLE_CATALOG.data_viz.direction` for the look this stands for. */
export function DataVizThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M12 50 h74" stroke="var(--chalk-dim)" stroke-width="1.4" />
      <rect x="18" y="30" width="11" height="20" fill="var(--accent-2)" />
      <rect x="34" y="18" width="11" height="32" fill="var(--accent-1)" />
      <rect x="50" y="24" width="11" height="26" fill="var(--accent-3)" />
      <rect x="66" y="36" width="11" height="14" fill="var(--accent-4)" />
    </svg>
  );
}
