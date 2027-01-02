"use client";

import { useSyncExternalStore } from "react";

function subscribeToNothing(): () => void {
  return () => {};
}

/**
 * Hydration-safe "are we on the client" flag.
 *
 * Both board renderers need it for the same reason: the document they put in `srcdoc` can only be
 * built in a browser — the HTML path needs `DOMParser` to sanitize a fragment, and the persistent
 * path needs `window.location.origin` for a CSP that must name absolute URLs. Reading either during
 * a server render and again on the client is a hydration mismatch, so both wait for this.
 *
 * Extracted when `PersistentBoard` arrived (task 1.8a slice 3) rather than copied, because the
 * second copy of a hydration guard is how one of them stops matching the other.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}
