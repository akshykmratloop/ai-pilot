import type { StyleThumbProps } from "./types";

/** kinetic_typography — see `STYLE_CATALOG.kinetic_typography.direction` for the look this stands for. */
export function KineticTypographyThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect x="12" y="12" width="48" height="9" rx="2" fill="var(--chalk)" />
      <rect x="12" y="26" width="72" height="13" rx="2" fill="var(--accent-1)" />
      <rect x="12" y="44" width="30" height="6" rx="2" fill="var(--chalk-dim)" />
    </svg>
  );
}
