import type { StyleThumbProps } from "./types";

/** system_architecture — see `STYLE_CATALOG.system_architecture.direction` for the look this stands for. */
export function SystemArchitectureThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="12"
        y="10"
        width="72"
        height="11"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <rect x="12" y="25" width="34" height="11" rx="2" fill="var(--accent-2)" />
      <rect x="50" y="25" width="34" height="11" rx="2" fill="var(--accent-2)" opacity="0.6" />
      <rect
        x="12"
        y="40"
        width="72"
        height="11"
        rx="2"
        fill="none"
        stroke="var(--chalk-dim)"
        stroke-width="1.4"
      />
    </svg>
  );
}
