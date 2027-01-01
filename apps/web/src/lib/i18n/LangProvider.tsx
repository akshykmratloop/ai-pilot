"use client";

import { strings, type Catalog, type LangCode } from "@aipilot/protocol";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { persistLang } from "./langCookie";

interface LangValue {
  lang: LangCode;
  setLang: (lang: LangCode) => void;
}

/**
 * The language the client tree renders in.
 *
 * **Why a context and not a module constant:** the language is decided per request, from the URL
 * and the `aria_lang` cookie, in `app/page.tsx` (§2.4) — a module constant could never become
 * that. **Why not a provider in the root layout:** reading a cookie there opts the entire app out
 * of static prerendering, which is exactly what §2.4 avoided; the cookie is read in `page.tsx`
 * and threaded into `RoomShell` as a prop, so `RoomShell` is where this provider belongs.
 *
 * The default is `en` rather than a throw, because three surfaces legitimately render outside any
 * lesson — `app/error.tsx`, `app/not-found.tsx` and the root layout's metadata — and a 404 that
 * crashed for want of a language would be worse than a 404 in English.
 */
const LangContext = createContext<LangValue>({ lang: "en", setLang: () => {} });

export interface LangProviderProps {
  /** Where the language starts. The picker may change it without a navigation. */
  lang: LangCode;
  children: ReactNode;
}

/**
 * Holds the language as STATE, seeded from the server.
 *
 * Picking a language is not a navigation. `router.replace("/?lang=hi")` would work — `/` is
 * already dynamic, so it costs no prerender — but it is a server round trip to change the words
 * on a page the student is already typing into, and it risks the half-typed topic. State
 * re-renders the copy in the same frame; `persistLang` writes the cookie and the `<html>`
 * attributes so a reload and a deep link agree with what is on screen.
 */
export function LangProvider({ lang: initial, children }: LangProviderProps) {
  const [lang, setLangState] = useState<LangCode>(initial);

  const setLang = useCallback((next: LangCode) => {
    setLangState(next);
    persistLang(next);
  }, []);

  const value = useMemo<LangValue>(() => ({ lang, setLang }), [lang, setLang]);
  return <LangContext value={value}>{children}</LangContext>;
}

export function useLang(): LangCode {
  return useContext(LangContext).lang;
}

/** The picker's setter. Outside a provider it is a no-op, which is correct for the 404 page. */
export function useSetLang(): (lang: LangCode) => void {
  return useContext(LangContext).setLang;
}

/**
 * The dictionary for the current language.
 *
 * Memoised per language so a component that destructures one domain does not get a new object
 * identity on every render — `strings()` itself returns a stable reference, and this keeps that
 * true for anything that puts the result in a dependency array.
 */
export function useStrings(): Catalog {
  const lang = useLang();
  return useMemo(() => strings(lang), [lang]);
}
