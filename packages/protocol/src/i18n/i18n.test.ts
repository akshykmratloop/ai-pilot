import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "../events";
import { LANGUAGES, LANG_CODES } from "../language";
import { CATALOG, strings } from "./index";

const DOMAINS = ["launcher", "classroom", "shell", "voice", "api"] as const;

/** Every leaf of one language's catalog, as `path → value`, with arrays flattened. */
function leaves(value: unknown, path: string, into: Map<string, unknown>): void {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => leaves(entry, `${path}[${index}]`, into));
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, child] of Object.entries(value)) leaves(child, `${path}.${key}`, into);
    return;
  }
  into.set(path, value);
}

function catalogLeaves(lang: (typeof LANG_CODES)[number]): Map<string, unknown> {
  const out = new Map<string, unknown>();
  leaves(CATALOG[lang], lang, out);
  return out;
}

/** Strips the language prefix so two languages' key sets can be compared directly. */
function keySet(lang: (typeof LANG_CODES)[number]): string[] {
  return [...catalogLeaves(lang).keys()].map((key) => key.slice(lang.length + 1)).sort();
}

describe("the catalog is complete", () => {
  /**
   * The type already makes a missing KEY a compile error. This asserts the thing the type cannot:
   * that no value is an empty string, and that the two languages have the identical key set —
   * which `Record<LangCode, Catalog>` does NOT guarantee for the `examples` array, where a short
   * translation would type-check and silently drop a chip.
   */
  it("gives every language the same keys", () => {
    const reference = keySet(LANG_CODES[0]);
    for (const lang of LANG_CODES.slice(1)) {
      expect(keySet(lang), `${lang} differs from ${LANG_CODES[0]}`).toEqual(reference);
    }
    expect(reference.length).toBeGreaterThan(100);
  });

  it.each(LANG_CODES)("%s has no empty string and no missing interpolation", (lang) => {
    for (const [path, value] of catalogLeaves(lang)) {
      if (typeof value === "function") continue;
      expect(typeof value, path).toBe("string");
      expect((value as string).trim().length, path).toBeGreaterThan(0);
    }
  });

  it.each(LANG_CODES)("%s carries all five domains", (lang) => {
    expect(Object.keys(CATALOG[lang]).sort()).toEqual([...DOMAINS].sort());
  });

  /** The API half is keyed by the error enum, so a new code cannot ship without kid-safe copy. */
  it.each(LANG_CODES)("%s has a kid-safe message for every error code", (lang) => {
    expect(Object.keys(strings(lang).api.kidSafe).sort()).toEqual([...ERROR_CODES].sort());
  });
});

describe("the Hindi half is actually Hindi", () => {
  /**
   * The failure this guards against is a half-done translation: the type is satisfied by copying
   * the English file, so without this a Hindi lesson could ship with English chrome. Numerals,
   * '404' and the two-letter language chips are the allow-list — Devanagari digits are a
   * deliberate non-goal (`language.ts` says why `numerals` is absent).
   */
  it.each(DOMAINS)("%s is written in Devanagari", (domain) => {
    const values = [...catalogLeaves("hi")]
      .filter(([path]) => path.startsWith(`hi.${domain}`))
      .map(([, value]) => value)
      .filter((value): value is string => typeof value === "string");

    expect(values.length).toBeGreaterThan(0);
    for (const value of values) {
      expect(value, value).toMatch(/[ऀ-ॿ]/);
    }
  });

  /** The leaf walk skips functions, so the interpolated strings need their own pass. */
  it("writes the interpolated strings in Devanagari too", () => {
    const hi = strings("hi");
    const rendered = [
      hi.launcher.topicHint(2, 200),
      hi.launcher.topicTooShort(2),
      hi.launcher.topicTooLong(200),
      hi.shell.homeLink(hi.shell.appName),
      hi.shell.themeLabel(hi.shell.themeSystem, hi.shell.themeDark),
      hi.shell.errorReference("abc123"),
      hi.voice.noVoiceForLanguage(LANGUAGES.hi.nativeName),
    ];
    for (const value of rendered) expect(value, value).toMatch(/[ऀ-ॿ]/);
  });

  it("does not leave English copy in the Hindi catalog", () => {
    const hi = [...catalogLeaves("hi")];
    const en = catalogLeaves("en");
    const identical = hi.filter(
      ([path, value]) =>
        typeof value === "string" && value === en.get(`en.${path.slice("hi.".length)}`),
    );
    expect(identical.map(([path]) => path)).toEqual([]);
  });

  it("names each language the way that language names itself", () => {
    // The picker reads `nativeName`, not the catalog, so this pins the two together: a Hindi
    // speaker scanning the chip looks for हिन्दी, in Devanagari, in both catalogs.
    expect(LANGUAGES.hi.nativeName).toMatch(/[ऀ-ॿ]/);
    expect(LANGUAGES.en.nativeName).not.toMatch(/[ऀ-ॿ]/);
  });
});

describe("interpolated strings", () => {
  it.each(LANG_CODES)("%s keeps the numbers it is given", (lang) => {
    const launcher = strings(lang).launcher;
    expect(launcher.topicHint(2, 200)).toContain("200");
    expect(launcher.topicHint(2, 200)).toContain("2");
    expect(launcher.topicTooShort(2)).toContain("2");
    expect(launcher.topicTooLong(200)).toContain("200");
    expect(strings(lang).shell.errorReference("abc123")).toContain("abc123");
    expect(strings(lang).shell.homeLink(strings(lang).shell.appName)).toContain(
      strings(lang).shell.appName,
    );
  });

  it.each(LANG_CODES)("%s names the language in the no-voice banner", (lang) => {
    const banner = strings(lang).voice.noVoiceForLanguage(LANGUAGES.hi.nativeName);
    expect(banner).toContain(LANGUAGES.hi.nativeName);
  });
});
