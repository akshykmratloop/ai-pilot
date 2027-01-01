import { createTts } from "./tts/registry";

/**
 * Whether this document may make sound yet, and how to take the permission it has.
 *
 * Browsers will not speak until the user has interacted with the page. Aria's whole lesson is
 * spoken, so a lesson that auto-starts without that interaction is silent with no explanation — the
 * worst of the three outcomes, because the student cannot tell it from a broken app.
 */

interface UserActivation {
  readonly hasBeenActive: boolean;
}

/**
 * Has this document been interacted with at least once?
 *
 * `navigator.userActivation.hasBeenActive` is **sticky** activation (Context7 `/mdn/content`): true
 * once the user has interacted, "or the activation was carried over from a previous page in the same
 * tab or frame". That last clause is what this app needs, because the launcher reaches the classroom
 * by a same-document soft navigation (`router.push` in `TopicLauncher`), so the click that started
 * the lesson carries its activation into the classroom — while a deep link to `/?topic=…` opened in
 * a fresh tab carries none.
 *
 * **Absent ⇒ treated as active.** The property is not universal, and failing closed would put a
 * Start button in front of every student on a browser that can speak perfectly well. The cost of
 * the other error is one extra click on a browser that reports nothing.
 */
export function hasGesture(): boolean {
  const activation = (navigator as Navigator & { userActivation?: UserActivation }).userActivation;
  return activation === undefined || activation.hasBeenActive;
}

/**
 * Spend the gesture now, on silence, so the first real sentence is not the one that gets refused.
 *
 * Called from a click handler — the launcher's submit — where the activation is fresh. Chrome keeps
 * the speech queue unlocked afterwards for the life of the document, so priming once is enough.
 *
 * **No `AudioContext` is constructed.** Phase 1 speaks through Web Speech alone, which has no audio
 * graph, so creating a context in order to `resume()` it would add one that nothing feeds and one
 * more thing to leak. Tasks 2.8 (Cartesia through Web Audio) and 4.4 (the sound engine) are what
 * bring a real context, and this is the place they will resume it.
 */
export function primeSpeech(): void {
  try {
    createTts().prime?.();
  } catch {
    // A browser that refuses to be primed is a browser that will refuse to speak. The banner in
    // `TeacherPanel` is how the student hears about that, not a thrown error on a button press.
  }
}
