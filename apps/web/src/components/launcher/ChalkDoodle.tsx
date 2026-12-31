import { cx } from "@/components/ui";

export interface ChalkDoodleProps {
  className?: string;
}

/** Decorative chalk sketches (atom, leaf, ringed planet). Always `aria-hidden`. */
export function ChalkDoodle({ className }: ChalkDoodleProps) {
  return (
    <svg
      viewBox="0 0 320 200"
      aria-hidden="true"
      focusable="false"
      className={cx("pointer-events-none select-none", className)}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Atom */}
      <g transform="translate(70 70)" stroke="var(--accent-2)" strokeWidth="2.5" opacity="0.9">
        <ellipse rx="44" ry="17" />
        <ellipse rx="44" ry="17" transform="rotate(60)" />
        <ellipse rx="44" ry="17" transform="rotate(-60)" />
        <circle r="5" fill="var(--accent-1)" stroke="none" />
        <circle cx="44" cy="0" r="3" fill="var(--accent-2)" stroke="none" />
        <circle cx="-22" cy="-38" r="3" fill="var(--accent-2)" stroke="none" />
      </g>

      {/* Leaf */}
      <g transform="translate(170 120)" stroke="var(--accent-3)" strokeWidth="2.5" opacity="0.9">
        <path d="M0 60 C -40 30, -30 -20, 30 -50 C 60 10, 40 50, 0 60 Z" />
        <path d="M0 58 C 8 30, 16 5, 28 -44" strokeDasharray="6 5" />
        <path d="M6 34 C 14 30, 22 28, 30 28 M10 16 C 18 12, 24 10, 32 10" strokeWidth="2" />
      </g>

      {/* Ringed planet */}
      <g transform="translate(262 58)" stroke="var(--accent-1)" strokeWidth="2.5" opacity="0.9">
        <circle r="24" stroke="var(--chalk)" />
        <path d="M-14 -8 C -4 -2, 6 -2, 16 -10" stroke="var(--chalk-dim)" strokeWidth="2" />
        <path d="M-10 10 C -2 14, 8 12, 14 6" stroke="var(--chalk-dim)" strokeWidth="2" />
        <ellipse rx="42" ry="10" transform="rotate(-18)" strokeDasharray="90 28" />
        <circle cx="38" cy="-30" r="2.5" fill="var(--accent-4)" stroke="none" />
        <circle cx="-44" cy="26" r="2" fill="var(--chalk)" stroke="none" />
      </g>

      {/* Stray chalk marks */}
      <path
        d="M22 160 l10 -4 M36 170 l6 -9"
        stroke="var(--chalk-dim)"
        strokeWidth="2"
        opacity="0.6"
      />
      <path
        d="M290 150 l-8 6 M300 162 l-10 2"
        stroke="var(--chalk-dim)"
        strokeWidth="2"
        opacity="0.6"
      />
    </svg>
  );
}
