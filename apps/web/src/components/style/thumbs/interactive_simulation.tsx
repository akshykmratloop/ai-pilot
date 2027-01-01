import type { StyleThumbProps } from "./types";

/** interactive_simulation — see `STYLE_CATALOG.interactive_simulation.direction` for the look this stands for. */
export function InteractiveSimulationThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M48 10 v18" stroke="var(--chalk-dim)" stroke-width="1.4" />
      <circle cx="48" cy="32" r="7" fill="var(--accent-2)" />
      <path
        d="M48 10 l-16 22"
        stroke="var(--chalk)"
        stroke-width="1.2"
        stroke-dasharray="3 3"
        fill="none"
      />
      <rect x="16" y="46" width="64" height="4" rx="2" fill="var(--chalk-dim)" />
      <circle cx="54" cy="48" r="5" fill="var(--accent-1)" />
    </svg>
  );
}
