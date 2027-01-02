/**
 * The `requestAnimationFrame` loop: the one place in the engine that asks what time it is.
 *
 * Everything it decides, it asks `clock.ts` — which is pure — and everything it writes, it asks
 * `verbs.ts`. What is left here is the part that cannot be unit-tested in this repo's jsdom at all:
 * scheduling, pausing, and surviving a throw. The clock split exists so that only this thin file is
 * untestable, and even it is testable through a stand-in window (`client.testkit.ts` supplies one),
 * with the real-frame assertion left to Playwright as slice 3 established.
 *
 * **One clock per render, never per class.** `frame/client.ts` stops this one before `clearBoard`
 * destroys the `<svg>` it writes to; a survivor would tick against detached elements forever.
 */

import type { RenderedNode, ResolvedVerb } from "../render";
import type { SceneVerb } from "../sceneGraph";
import { fireCue, isSettled, progressOf, type ClockOptions, type CueTimes } from "./clock";
import { writerForVerb, type VerbWriter } from "./verbs";

/**
 * The two flags the host writes on `<html>`, read here and written in `frame/client.ts`.
 *
 * Declared beside the reader rather than the writer because the reader is what gives them meaning:
 * before this file, `bb-paused` reached only a CSS rule and `data-reduced-motion` reached nothing
 * at all. `sandboxDocument.ts` carries the matching CSS selector, which `basestyle` pins.
 */
export const PAUSED_CLASS = "bb-paused";
export const REDUCED_MOTION_ON = "on";

/** Reported when a verb throws mid-tick and no `Error` name is available. */
export const TICK_FAILED = "tick_failed";

/**
 * What the driver needs from its window — no `performance`, because rAF hands it the timestamp.
 *
 * `FrameWindow` satisfies this structurally, so `client.ts` passes its own window straight through
 * and a test can hand over a stand-in whose frames it runs by hand.
 */
export interface DriverWindow {
  document: Document;
  requestAnimationFrame(callback: (time: number) => void): number;
  cancelAnimationFrame(handle: number): void;
}

/** The frame's single retained handle on a running board (D5). */
export interface Clock {
  /** "Every sentence cue up to `index` has now fired" — catch-up, not an edge (see `clock.ts`). */
  cue(index: number): void;
  setPaused(paused: boolean): void;
  setReducedMotion(on: boolean): void;
  stop(): void;
}

interface Track {
  verb: SceneVerb;
  target: RenderedNode;
  write: VerbWriter;
}

/**
 * The verbs this clock can actually move, with their writers built once.
 *
 * Built up front rather than per frame because each writer is a closure over its arguments, and a
 * 40-verb scene at 60 fps would otherwise allocate 2,400 of them a second. A verb with no writer —
 * `morph`, `count` and `flow`, deferred to slice 2d — is dropped here rather than skipped every
 * frame, which also keeps it out of the settle test: motion nobody can write is not motion to wait
 * for.
 */
function trackList(verbs: readonly ResolvedVerb[]): Track[] {
  const tracks: Track[] = [];
  for (const resolved of verbs) {
    const write = writerForVerb(resolved);
    if (write !== null) tracks.push({ verb: resolved.verb, target: resolved.target, write });
  }
  return tracks;
}

function flagsOf(doc: Document): { paused: boolean; reducedMotion: boolean } {
  const root = doc.documentElement;
  return {
    paused: root.classList.contains(PAUSED_CLASS),
    reducedMotion: root.dataset.reducedMotion === REDUCED_MOTION_ON,
  };
}

/**
 * Starts the loop and returns the handle the frame holds.
 *
 * `onError` posts `render_error` for the visual being drawn. It exists because `client.ts`'s own
 * try/catch wraps `drawScene` ONLY: a verb that throws three frames later is an unhandled error
 * inside rAF, which stops the board with no message — a blank, silent failure, which is the G5
 * breach this slice would otherwise have introduced by making the board move at all.
 */
export function startClock(
  win: DriverWindow,
  verbs: readonly ResolvedVerb[],
  onError: (code: string) => void,
): Clock {
  const tracks = trackList(verbs);
  const timed = tracks.map((track) => track.verb);
  const flags = flagsOf(win.document);

  let options: ClockOptions = { reducedMotion: flags.reducedMotion };
  let paused = flags.paused;
  let cues: CueTimes = new Map<number, number>();
  let elapsedMs = 0;
  let lastMs: number | null = null;
  let handle: number | null = null;
  let stopped = false;

  function cancel(): void {
    if (handle !== null) win.cancelAnimationFrame(handle);
    handle = null;
  }

  function stop(): void {
    stopped = true;
    cancel();
  }

  function schedule(): void {
    // A board with nothing to animate asks for no frame at all. Most scenes are still pictures, and
    // a wasted callback per render is the kind of cost that is invisible until there are eight.
    if (stopped || paused || handle !== null || tracks.length === 0) return;
    handle = win.requestAnimationFrame(tick);
  }

  function tick(now: number): void {
    handle = null;
    if (stopped || paused) return;
    // The first frame advances nothing, so t=0 is written before any motion: a `fade` begins at
    // opacity 0 rather than part way through, whatever the page's own timeline says the time is.
    elapsedMs += lastMs === null ? 0 : Math.max(0, now - lastMs);
    lastMs = now;
    try {
      for (const track of tracks) {
        const progress = progressOf(track.verb, elapsedMs, cues, options);
        if (progress !== null) track.write(track.target, progress);
      }
    } catch (error) {
      stop();
      onError(error instanceof Error ? error.name : TICK_FAILED);
      return;
    }
    // Settled means no verb can change again, so the board keeps its last frame for free.
    if (isSettled(timed, elapsedMs, cues, options)) return;
    schedule();
  }

  schedule();

  return {
    cue: (index: number) => {
      cues = fireCue(cues, index, elapsedMs);
      schedule();
    },
    setPaused: (next: boolean) => {
      if (next === paused) return;
      paused = next;
      // The pause itself is not elapsed time. Dropping `lastMs` makes the board resume where it
      // stopped instead of jumping forward by however long the class stood still.
      lastMs = null;
      if (paused) cancel();
      else schedule();
    },
    setReducedMotion: (on: boolean) => {
      options = { reducedMotion: on };
      schedule();
    },
    stop,
  };
}
