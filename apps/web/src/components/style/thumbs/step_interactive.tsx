import type { StyleThumbProps } from "./types";

/** step_interactive — see `STYLE_CATALOG.step_interactive.direction` for the look this stands for. */
export function StepInteractiveThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle cx="20" cy="30" r="6" fill="var(--chalk-dim)" />
      <circle cx="44" cy="30" r="8" fill="var(--accent-1)" />
      <circle cx="70" cy="30" r="6" fill="none" stroke="var(--chalk-dim)" stroke-width="1.6" />
      <path d="M26 30 h10 M52 30 h10" stroke="var(--chalk)" stroke-width="1.4" />
      <path d="M78 26 l6 4 l-6 4 z" fill="var(--chalk)" />
    </svg>
  );
}
