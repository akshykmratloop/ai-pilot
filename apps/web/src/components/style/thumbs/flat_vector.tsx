import type { StyleThumbProps } from "./types";

/** flat_vector — see `STYLE_CATALOG.flat_vector.direction` for the look this stands for. */
export function FlatVectorThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect x="12" y="20" width="26" height="26" rx="3" fill="var(--accent-2)" />
      <circle cx="58" cy="26" r="11" fill="var(--accent-3)" />
      <path d="M48 52 l12 -14 l12 14 z" fill="var(--accent-1)" />
      <rect x="12" y="12" width="70" height="3" rx="1.5" fill="var(--chalk)" />
    </svg>
  );
}
