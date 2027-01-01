import type { StyleThumbProps } from "./types";

/** venn — see `STYLE_CATALOG.venn.direction` for the look this stands for. */
export function VennThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle cx="38" cy="30" r="17" fill="var(--accent-2)" opacity="0.55" />
      <circle cx="58" cy="30" r="17" fill="var(--accent-1)" opacity="0.55" />
      <circle cx="38" cy="30" r="17" fill="none" stroke="var(--chalk)" stroke-width="1.2" />
      <circle cx="58" cy="30" r="17" fill="none" stroke="var(--chalk)" stroke-width="1.2" />
    </svg>
  );
}
