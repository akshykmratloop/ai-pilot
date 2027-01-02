"use client";

import {
  LANGUAGES,
  LANG_CODES,
  STYLE_IDS,
  langAttributes,
  type LangCode,
  type SceneBoardItem,
} from "@aipilot/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { fontFloorPx } from "./audit";
import { createBridge, type Bridge, type BridgeOptions } from "./bridge";
import type { AuditReport, ParentMessage } from "./messages";

/**
 * The persistent frame's lifecycle and the scenes it has been asked to draw.
 *
 * **What it holds is scene TEXT, keyed by `visualId` — never parsed documents.** The parser lives
 * in the frame's own bundle (that is what §3.11's 120 KB budget buys), so holding parsed graphs
 * here would pull it into the eager parent bundle, which `importHygiene.test.ts` exists to prevent.
 * The text is kept so the stack can redraw after a frame-level error; a re-parse of a ≤ 6 000
 * character document is milliseconds.
 *
 * **One frame per class, and "class" means this hook's mount — not the lesson id.** A retry starts
 * a NEW lesson while the screen stays mounted (`ClassroomScreen.tsx`'s `onRetry` calls
 * `startLesson`), so keying the frame to `lessonId` would reboot it on exactly the transition the
 * slice's first acceptance criterion is about. A lesson change clears the stack and keeps the frame.
 */

export type SlotStatus = "pending" | "ready" | "failed";

export interface BoardStackOptions {
  level: Parameters<typeof fontFloorPx>[0];
  /** The lesson's language, used for the floor until a scene states its own. */
  lang: LangCode;
  /** Changing this clears the stack; it never recreates the frame. */
  lessonId: string | null;
  onAudit?: BridgeOptions["onAudit"];
  /** Fired with the step's own id so a caller can write the `visual-ready` mark for it. */
  onRendered?: (visualId: string, ms: number) => void;
  onError?: (message: string) => void;
}

export interface BoardStack {
  /** Ref callback for the iframe; attaches the bridge in the same task the element is inserted. */
  attach: (iframe: HTMLIFrameElement | null) => (() => void) | undefined;
  /** Sends a scene to the frame and records it, so a later redraw needs no producer. */
  draw: (item: SceneBoardItem) => void;
  statusOf: (visualId: string) => SlotStatus | undefined;
  /** The picture the frame is currently showing, for the audit's staleness filter. */
  currentVisualId: string | null;
  setPaused: (paused: boolean) => void;
  /**
   * Tells the board every sentence cue up to `index` has fired. 0-based; never negative.
   *
   * Catch-up rather than an edge (`clock.ts` explains why), so re-sending a number it already has
   * is harmless — which is what lets `PersistentBoard` send one straight after every `draw`.
   */
  cue: (index: number) => void;
}

/** Matches the media query the whole app reads for F6. */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * How many messages may wait for a frame that has not attached yet.
 *
 * The window is one commit wide, so in practice this holds two or three. It is capped anyway
 * because a frame that never attaches must not grow an unbounded queue, and the eviction is
 * oldest-first because a later `render` supersedes an earlier one by definition.
 */
const MAX_QUEUED_MESSAGES = 16;

export function useBoardStack(options: BoardStackOptions): BoardStack {
  const bridgeRef = useRef<Bridge | null>(null);
  const scenes = useRef(new Map<string, string>());
  const [statuses, setStatuses] = useState<Record<string, SlotStatus>>({});
  const [currentVisualId, setCurrentVisualId] = useState<string | null>(null);

  /* Stable callbacks for a bridge that outlives every render. See `useSceneAudit` for why — and
     for why this is synced in an effect rather than during render. The bridge and the flush in
     `attach` read it only from port callbacks and from `draw`, all of which run after effects. */
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  }, [options]);

  const mark = useCallback((visualId: string, status: SlotStatus) => {
    setStatuses((previous) =>
      previous[visualId] === status ? previous : { ...previous, [visualId]: status },
    );
  }, []);

  /**
   * Messages asked for before the frame existed, replayed in order once it attaches.
   *
   * **This queue is a defect fix, and the defect was invisible to jsdom.** `PersistentBoard` builds
   * its `srcdoc` behind `useIsClient`, whose `useSyncExternalStore` returns `false` for the
   * hydration render and `true` immediately after — so the iframe, and therefore this hook's ref
   * callback, arrive one commit LATER than the effect that draws the opening scene. A bare
   * `bridgeRef.current?.send(…)` dropped that scene on the floor, and because `PersistentBoard`
   * records what it has drawn, nothing ever asked again: a permanently blank board, in silence.
   *
   * In a client-only render — which is every unit test in this repo — `getSnapshot` wins on the
   * first render, the iframe is there before any effect runs, and the bug cannot occur. It took the
   * first Playwright run on `/board-lab` to see it. The classroom hid it too, because there `item`
   * is null until a step's picture arrives, which is always well after the frame.
   */
  const queued = useRef<ParentMessage[]>([]);

  const post = useCallback((message: ParentMessage) => {
    const bridge = bridgeRef.current;
    if (bridge) {
      bridge.send(message);
      return;
    }
    if (queued.current.length >= MAX_QUEUED_MESSAGES) queued.current.shift();
    queued.current.push(message);
  }, []);

  const attach = useCallback(
    (iframe: HTMLIFrameElement | null) => {
      if (!iframe) return undefined;
      const bridge = createBridge(iframe, {
        onAudit: (report: AuditReport) => latest.current.onAudit?.(report),
        onRendered: (visualId, ms) => {
          mark(visualId, "ready");
          setCurrentVisualId(visualId);
          latest.current.onRendered?.(visualId, ms);
        },
        // Per slot, never latching: one scene failing must not cost the class its board.
        onRenderError: (visualId) => mark(visualId, "failed"),
        onError: (message) => latest.current.onError?.(message),
      });
      bridgeRef.current = bridge;
      /* Flushed here rather than in an effect: the ref callback runs during commit, so anything
         queued by the previous commit's effects reaches the frame in the same task it becomes
         reachable — and `send` arms each render's deadline at the flush, which is when the clock
         should start. */
      const waiting = queued.current;
      queued.current = [];
      for (const message of waiting) bridge.send(message);
      return () => {
        bridge.dispose();
        if (bridgeRef.current === bridge) bridgeRef.current = null;
      };
    },
    [mark],
  );

  const draw = useCallback(
    (item: SceneBoardItem) => {
      const { body, visualId } = item;
      scenes.current.set(visualId, body.text);
      mark(visualId, "pending");
      const attributes = langAttributes(LANGUAGES[body.lang]);
      const message: ParentMessage = {
        type: "render",
        visualId,
        scene: body.text,
        preset: body.preset,
        lang: body.lang,
        // From the registry, never derived in the frame: `hi-IN` is regional on purpose, and the
        // engine holding its own copy of the registry is what the hygiene guard forbids.
        htmlLang: attributes.lang,
        dir: attributes.dir,
        fontFloorPx: fontFloorPx(latest.current.level, body.lang),
        // The catalog the parser judges the scene's own header against, from the registry itself.
        // Omitting these is what the first Playwright run caught: `validate.ts` requires both, so
        // every render message was dropped inside the frame and the board stayed empty in silence.
        presets: [...STYLE_IDS],
        langs: [...LANG_CODES],
      };
      post(message);
    },
    [mark, post],
  );

  /**
   * A new lesson in the same mount: the pictures are gone, the frame is not.
   *
   * `react-doctor/no-adjust-state-on-prop-change` reports this, and its usual remedy — reset the
   * state by giving the component a `key` — is the one thing this hook exists to prevent: a new key
   * remounts the subtree, which reloads the iframe's `srcdoc`, which is the reboot the slice's first
   * acceptance criterion forbids on exactly this transition (a retry starts a new lesson while the
   * screen stays mounted). The effect is therefore deliberate and stays. Do not "fix" it.
   */
  const { lessonId } = options;
  useEffect(() => {
    scenes.current.clear();
    setStatuses({});
    setCurrentVisualId(null);
  }, [lessonId]);

  /* F6, and §3.8 puts it in 1.8a explicitly rather than in 2.5. The flag is the deliverable here;
     slice 2b's tween core is what will read it. */
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const send = (on: boolean): void => post({ type: "reduced_motion", on });
    send(query.matches);
    const onChange = (event: MediaQueryListEvent): void => send(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [post]);

  const setPaused = useCallback(
    (paused: boolean) => {
      post({ type: paused ? "pause" : "resume" });
    },
    [post],
  );

  const cue = useCallback(
    (index: number) => {
      post({ type: "cue", index });
    },
    [post],
  );

  const statusOf = useCallback((visualId: string) => statuses[visualId], [statuses]);

  return { attach, draw, statusOf, currentVisualId, setPaused, cue };
}
