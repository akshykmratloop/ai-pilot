/**
 * Theme preference store. "system" means no override: CSS follows `prefers-color-scheme`.
 * An explicit choice is written to <html data-theme> (what the CSS reads) and to localStorage.
 */
export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "aria-theme";
const CYCLE: readonly ThemePreference[] = ["system", "light", "dark"];

/** Inlined in <head> so a stored choice applies before first paint (no theme flash). */
export const THEME_INIT_SCRIPT =
  `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});` +
  `if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t)}}catch(e){}})();`;

const listeners = new Set<() => void>();

export function getThemePreference(): ThemePreference {
  if (typeof document === "undefined") return "system";
  const value = document.documentElement.getAttribute("data-theme");
  return value === "light" || value === "dark" ? value : "system";
}

export function getServerThemePreference(): ThemePreference {
  return "system";
}

export function setThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  if (preference === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", preference);
  persist(preference);
  listeners.forEach((listener) => listener());
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function nextThemePreference(current: ThemePreference): ThemePreference {
  const index = CYCLE.indexOf(current);
  return CYCLE[(index + 1) % CYCLE.length] ?? "system";
}

function persist(preference: ThemePreference): void {
  try {
    if (preference === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be blocked (private mode, disabled cookies). The choice still applies
    // for this page via the data-theme attribute; it simply won't survive a reload.
  }
}
