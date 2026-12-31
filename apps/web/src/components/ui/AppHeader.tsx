import type { LangCode } from "@aipilot/protocol";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { ThemeToggle } from "./ThemeToggle";
import { Wordmark } from "./Wordmark";

export interface AppHeaderProps {
  /** Controls on the right; defaults to the theme toggle. */
  actions?: ReactNode;
  /** Passed to `Wordmark`, which cannot use the hook — see the note there. */
  lang?: LangCode;
  className?: string;
}

/** Fixed chrome at the top of the app shell. Sits OUTSIDE the scroll region, so it never moves. */
export function AppHeader({ actions, lang = "en", className }: AppHeaderProps) {
  return (
    <header
      className={cx(
        "flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-bg px-4 sm:px-6",
        className,
      )}
    >
      <Wordmark lang={lang} />
      <div className="flex items-center gap-2">{actions ?? <ThemeToggle />}</div>
    </header>
  );
}
