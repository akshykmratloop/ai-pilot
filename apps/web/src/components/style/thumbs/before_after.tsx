import type { StyleThumbProps } from "./types";

/** before_after — see `STYLE_CATALOG.before_after.direction` for the look this stands for. */
export function BeforeAfterThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect x="10" y="12" width="36" height="36" rx="2" fill="var(--chalk-dim)" opacity="0.5" />
      <rect x="50" y="12" width="36" height="36" rx="2" fill="var(--accent-3)" opacity="0.7" />
      <path d="M48 8 v44" stroke="var(--chalk)" stroke-width="2" />
      <circle cx="48" cy="30" r="5" fill="var(--chalk)" />
    </svg>
  );
}
