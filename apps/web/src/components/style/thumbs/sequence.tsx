import type { StyleThumbProps } from "./types";

/** sequence — see `STYLE_CATALOG.sequence.direction` for the look this stands for. */
export function SequenceThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M26 10 v40 M70 10 v40" stroke="var(--chalk-dim)" stroke-width="1.4" />
      <rect x="20" y="6" width="12" height="6" rx="1" fill="var(--chalk)" />
      <rect x="64" y="6" width="12" height="6" rx="1" fill="var(--chalk)" />
      <path d="M26 22 h44" stroke="var(--accent-2)" stroke-width="1.6" />
      <path d="M70 22 l-5 -3 v6 z" fill="var(--accent-2)" />
      <path d="M70 36 H26" stroke="var(--accent-1)" stroke-width="1.6" />
      <path d="M26 36 l5 -3 v6 z" fill="var(--accent-1)" />
    </svg>
  );
}
