import { LANGUAGES, LANG_CODES, langAttributes, type LangCode } from "@aipilot/protocol";

export const LANG_COOKIE = "aria_lang";

/** A year. The choice is a preference, not a session, and a child should not re-pick every visit. */
const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function isLangCode(value: string | undefined): value is LangCode {
  return value !== undefined && (LANG_CODES as readonly string[]).includes(value);
}

/**
 * The lesson language, by the precedence §2.4 settled on: `?lang=` beats the cookie beats `en`.
 *
 * The URL wins because a shared link must open in the language it was shared in, even on a device
 * whose owner picked the other one. Validation is not optional here — both inputs are attacker
 * controlled, and an unvalidated value would reach `<html lang>`.
 */
export function resolveLang(param?: string, cookie?: string): LangCode {
  if (isLangCode(param)) return param;
  if (isLangCode(cookie)) return cookie;
  return "en";
}

/**
 * The `<html>` attributes for every language, as data the inline script below can read.
 *
 * Generated from `LANGUAGES` rather than written out, so a new language is still one registry
 * entry: the allow-list cannot drift from the registry because it IS the registry.
 */
const LANG_ATTRIBUTES: Record<string, { lang: string; dir: "ltr" | "rtl" }> = Object.fromEntries(
  LANG_CODES.map((code) => [code, langAttributes(LANGUAGES[code])]),
);

/**
 * Inlined in `<head>` so `<html lang>` is right before first paint.
 *
 * It exists because the root layout cannot know the language: reading the cookie there would opt
 * the whole app out of static prerendering (§2.4), so the cookie is read in `app/page.tsx`, which
 * renders BELOW `<html>` and cannot set its attributes.
 *
 * It sets **attributes only** — never text. Text under a `lang` the copy does not match is the
 * failure mode this split was designed around, and it is avoided by shipping the strings first
 * (commit 4c) rather than by having a script patch them.
 *
 * The allow-list is a table lookup, so a hand-typed `?lang=<script>` resolves to nothing and the
 * document keeps the server's `lang="en"`.
 */
export const LANG_INIT_SCRIPT =
  `(function(){try{var A=${JSON.stringify(LANG_ATTRIBUTES)};` +
  `var p=new URLSearchParams(location.search).get("lang");` +
  `var m=document.cookie.match(/(?:^|;\\s*)${LANG_COOKIE}=([^;]*)/);` +
  `var a=A[p]||A[m&&decodeURIComponent(m[1])];` +
  `if(a){var e=document.documentElement;e.setAttribute("lang",a.lang);` +
  `e.setAttribute("dir",a.dir)}}catch(e){}})();`;

/** Writes the choice and applies it to `<html>` at once, so the page needs no reload. */
export function persistLang(lang: LangCode): void {
  const { lang: htmlLang, dir } = langAttributes(LANGUAGES[lang]);
  const root = document.documentElement;
  root.setAttribute("lang", htmlLang);
  root.setAttribute("dir", dir);
  try {
    document.cookie = `${LANG_COOKIE}=${lang};path=/;max-age=${LANG_COOKIE_MAX_AGE};samesite=lax`;
  } catch {
    // Cookies can be blocked. The choice still applies to this page through the attributes
    // above and the provider's state; it simply will not survive a reload.
  }
}
