import type { StyleThumbProps } from "./types";

/** dashboard — see `STYLE_CATALOG.dashboard.direction` for the look this stands for. */
export function DashboardThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect x="10" y="10" width="34" height="18" rx="2" fill="var(--accent-2)" opacity="0.7" />
      <rect
        x="50"
        y="10"
        width="36"
        height="18"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <rect
        x="10"
        y="32"
        width="34"
        height="18"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <rect x="50" y="32" width="36" height="18" rx="2" fill="var(--accent-1)" opacity="0.7" />
      <path d="M54 44 l8 -6 l6 4 l10 -8" fill="none" stroke="var(--chalk)" stroke-width="1.4" />
    </svg>
  );
}
