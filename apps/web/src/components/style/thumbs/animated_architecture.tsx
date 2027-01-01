import type { StyleThumbProps } from "./types";

/** animated_architecture — see `STYLE_CATALOG.animated_architecture.direction` for the look this stands for. */
export function AnimatedArchitectureThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="12"
        y="12"
        width="72"
        height="10"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <rect x="12" y="26" width="72" height="10" rx="2" fill="var(--accent-2)" opacity="0.6" />
      <rect
        x="12"
        y="40"
        width="72"
        height="10"
        rx="2"
        fill="none"
        stroke="var(--chalk-dim)"
        stroke-width="1.4"
      />
      <circle cx="30" cy="31" r="3.5" fill="var(--accent-1)" />
      <circle cx="52" cy="31" r="3.5" fill="var(--accent-1)" opacity="0.6" />
      <circle cx="72" cy="31" r="3.5" fill="var(--accent-1)" opacity="0.3" />
    </svg>
  );
}
