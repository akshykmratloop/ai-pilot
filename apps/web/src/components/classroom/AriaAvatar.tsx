import type { TeacherMood } from "./types";

interface AriaAvatarProps {
  mood: TeacherMood;
  size?: number;
  className?: string;
}

const ORIGIN = "[transform-box:fill-box] origin-center";
const THINKING_DOT_X = [44, 50, 56] as const;

function Eyes() {
  return (
    <g className={`${ORIGIN} animate-[aria-blink_4s_ease-in-out_infinite]`}>
      <circle cx="23" cy="27" r="3" className="fill-board" />
      <circle cx="41" cy="27" r="3" className="fill-board" />
    </g>
  );
}

function Mouth({ mood }: { mood: TeacherMood }) {
  if (mood === "speaking") {
    return (
      <ellipse
        cx="32"
        cy="41"
        rx="6"
        ry="4"
        className={`${ORIGIN} fill-board animate-[aria-talk_0.45s_ease-in-out_infinite]`}
      />
    );
  }
  const d = mood === "thinking" ? "M 26 41 H 38" : "M 25 39 Q 32 45 39 39";
  return <path d={d} className="fill-none stroke-board" strokeWidth="2.5" strokeLinecap="round" />;
}

function Accents({ mood }: { mood: TeacherMood }) {
  if (mood === "thinking") {
    return (
      <g className="fill-accent-1">
        {THINKING_DOT_X.map((x, i) => (
          <circle
            key={x}
            cx={x}
            cy="10"
            r="2"
            className="animate-[aria-bob_1.2s_ease-in-out_infinite]"
            style={{ animationDelay: `${i * 0.2}s` }}
          />
        ))}
      </g>
    );
  }
  if (mood === "listening") {
    return (
      <g
        className="fill-none stroke-accent-2 animate-[aria-listen_1.4s_ease-in-out_infinite]"
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        <path d="M 6 24 Q 3 32 6 40" />
        <path d="M 58 24 Q 61 32 58 40" />
      </g>
    );
  }
  return null;
}

export function AriaAvatar({ mood, size = 64, className }: AriaAvatarProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`block ${className ?? ""}`}
      role="img"
      aria-label={`Aria, ${mood}`}
    >
      <circle cx="32" cy="34" r="24" className="fill-chalk stroke-chalk-dim" strokeWidth="2" />
      <Eyes />
      <Mouth mood={mood} />
      <Accents mood={mood} />
    </svg>
  );
}
