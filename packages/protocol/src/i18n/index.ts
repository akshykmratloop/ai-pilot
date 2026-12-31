import type { LangCode } from "../language";
import { EN_API } from "./en/api";
import { EN_CLASSROOM } from "./en/classroom";
import { EN_LAUNCHER } from "./en/launcher";
import { EN_SHELL } from "./en/shell";
import { EN_VOICE } from "./en/voice";
import { HI_API } from "./hi/api";
import { HI_CLASSROOM } from "./hi/classroom";
import { HI_LAUNCHER } from "./hi/launcher";
import { HI_SHELL } from "./hi/shell";
import { HI_VOICE } from "./hi/voice";
import type { Catalog } from "./types";

export * from "./types";

/**
 * Every string either app shows, in every language it teaches.
 *
 * Split per language and per domain because the 200-line rule has no data-file exemption
 * (`.claude/rules/quality.md`) and one flat file would be roughly 130 keys twice over. The split
 * is a file-layout decision only: the catalog is assembled here, and `Record<LangCode, Catalog>`
 * is what the compiler checks, so a language missing a whole domain file still fails to build.
 */
export const CATALOG: Record<LangCode, Catalog> = {
  en: {
    launcher: EN_LAUNCHER,
    classroom: EN_CLASSROOM,
    shell: EN_SHELL,
    voice: EN_VOICE,
    api: EN_API,
  },
  hi: {
    launcher: HI_LAUNCHER,
    classroom: HI_CLASSROOM,
    shell: HI_SHELL,
    voice: HI_VOICE,
    api: HI_API,
  },
};

/**
 * The catalog for one language.
 *
 * A function rather than direct indexing so call sites read as `strings(lang).api.noSuchRoute`,
 * and so the lookup has one place to grow a fallback if a language is ever added without a
 * complete dictionary. It cannot need one today: the type forbids a partial language.
 */
export function strings(lang: LangCode): Catalog {
  return CATALOG[lang];
}
