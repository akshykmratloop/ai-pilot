import { strings, type LangCode } from "@aipilot/protocol";
import Link from "next/link";
import { cx } from "./cx";

export interface WordmarkProps {
  /** Renders as a link to the launcher when true (default). */
  asLink?: boolean;
  /**
   * The language to name the app in.
   *
   * A prop rather than `useStrings()` because this renders in both server and client positions —
   * `RoomShell` and `not-found.tsx` are server components, `ClassroomScreen` is a client one — and
   * a hook would force the whole header into the client bundle for one string.
   */
  lang?: LangCode;
  className?: string;
}

/** Small chalkboard mark + name in the display face. */
export function Wordmark({ asLink = true, lang = "en", className }: WordmarkProps) {
  const copy = strings(lang).shell;
  const content = (
    <>
      <svg
        viewBox="0 0 32 32"
        width="32"
        height="32"
        aria-hidden="true"
        focusable="false"
        className="shrink-0"
      >
        <rect x="2" y="5" width="28" height="20" rx="4" fill="var(--board-bg)" />
        <rect
          x="2"
          y="5"
          width="28"
          height="20"
          rx="4"
          fill="none"
          stroke="var(--board-frame)"
          strokeWidth="2"
        />
        <path
          d="M8 19 L13 11 L18 19"
          fill="none"
          stroke="var(--chalk)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M10 16 H16" stroke="var(--chalk)" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="23" cy="12" r="1.8" fill="var(--accent-1)" />
        <path d="M6 27 H26" stroke="var(--board-frame)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <span className="font-display text-xl font-bold tracking-tight text-text">
        {copy.appName}
      </span>
    </>
  );
  const classes = cx("inline-flex min-h-11 items-center gap-2 rounded-md", className);
  if (!asLink) return <span className={classes}>{content}</span>;
  return (
    <Link href="/" className={classes} aria-label={copy.homeLink(copy.appName)}>
      {content}
    </Link>
  );
}
