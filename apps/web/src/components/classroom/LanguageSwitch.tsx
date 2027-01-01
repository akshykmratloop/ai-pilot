"use client";

import { LANGUAGES, LANG_CODES, type LangCode } from "@aipilot/protocol";
import { useStrings } from "@/lib/i18n";

export interface LanguageSwitchProps {
  /** The language the CLASS is in, which during a switch is not yet the one the chrome shows. */
  lang: LangCode;
  /** Both halves of the switch: the chrome's language, and the lesson's. */
  onChange: (lang: LangCode) => void;
  /** True while the replacement class is streaming, so the student cannot start a third one. */
  busy: boolean;
}

/**
 * `[हिन्दी | EN]` in the classroom header (C4).
 *
 * Deliberately not the launcher's `SegmentedControl`: this control does not choose a setting, it
 * spends a model call and rewrites the rest of the class. It therefore shows which language the
 * CLASS is in — not which one the chrome is in — and disables itself while the replacement is on
 * its way, because pressing it twice would abandon the first replacement mid-plan.
 *
 * The label of each option is the language's own name, as on the launcher: a Hindi speaker looks
 * for हिन्दी, not for "Hindi".
 */
export function LanguageSwitch({ lang, onChange, busy }: LanguageSwitchProps) {
  const copy = useStrings().classroom;

  return (
    <div
      role="group"
      aria-label={copy.languageSwitchLabel}
      className="flex items-center gap-1 rounded-md border border-border bg-surface p-0.5"
    >
      {LANG_CODES.map((code) => {
        const active = code === lang;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            disabled={busy || active}
            onClick={() => onChange(code)}
            className={`rounded-sm px-2 py-1 text-xs font-medium transition-colors disabled:cursor-default ${
              active
                ? "bg-brand text-surface"
                : "text-text-dim hover:bg-surface-2 hover:text-text disabled:opacity-50"
            }`}
          >
            {LANGUAGES[code].nativeName}
          </button>
        );
      })}
    </div>
  );
}
