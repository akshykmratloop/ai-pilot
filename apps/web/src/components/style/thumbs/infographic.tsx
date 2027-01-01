import type { StyleThumbProps } from "./types";

/** infographic — see `STYLE_CATALOG.infographic.direction` for the look this stands for. */
export function InfographicThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle cx="22" cy="22" r="9" fill="var(--accent-3)" />
      <rect x="38" y="14" width="46" height="7" rx="2" fill="var(--chalk)" />
      <rect x="38" y="25" width="30" height="5" rx="2" fill="var(--chalk-dim)" />
      <rect x="12" y="40" width="20" height="10" rx="2" fill="var(--accent-1)" />
      <rect x="36" y="40" width="20" height="10" rx="2" fill="var(--accent-2)" />
      <rect x="60" y="40" width="24" height="10" rx="2" fill="var(--accent-4)" />
    </svg>
  );
}
