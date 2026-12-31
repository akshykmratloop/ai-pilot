"use client";

import { strings, type Catalog, type LangCode } from "@aipilot/protocol";
import { createContext, useContext, useMemo, type ReactNode } from "react";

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
const LangContext = createContext<LangCode>("en");

export interface LangProviderProps {
  lang: LangCode;
  children: ReactNode;
}

export function LangProvider({ lang, children }: LangProviderProps) {
  return <LangContext value={lang}>{children}</LangContext>;
}

export function useLang(): LangCode {
  return useContext(LangContext);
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
