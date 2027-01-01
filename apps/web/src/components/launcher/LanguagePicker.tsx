"use client";

import { LANGUAGES, LANG_CODES, type LangCode } from "@aipilot/protocol";
import { SegmentedControl, type SegmentedOption } from "@/components/ui";
import { useLang, useSetLang, useStrings } from "@/lib/i18n";

/**
 * Each language named in itself: a Hindi speaker scanning the control looks for हिन्दी, not for
 * "Hindi". Built from the registry, so adding a language adds a chip.
 */
const OPTIONS: readonly SegmentedOption<LangCode>[] = LANG_CODES.map((code) => ({
  value: code,
  label: LANGUAGES[code].nativeName,
}));

/**
 * The language control on the launcher.
 *
 * It sits BEFORE the level control and the examples, which is the accessibility ordering this
 * task settled on: a student who cannot read the English form should reach the thing that fixes
 * that first, not after tabbing through the form it is meant to translate.
 */
export function LanguagePicker() {
  const copy = useStrings().launcher;
  const lang = useLang();
  const setLang = useSetLang();

  return (
    <SegmentedControl
      label={copy.languageLabel}
      options={OPTIONS}
      value={lang}
      onChange={setLang}
    />
  );
}
