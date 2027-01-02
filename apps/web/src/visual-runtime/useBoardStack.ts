"use client";

import { LANGUAGES, langAttributes, type LangCode, type SceneBoardItem } from "@aipilot/protocol";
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
}

/** Matches the media query the whole app reads for F6. */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function useBoardStack(options: BoardStackOptions): BoardStack {
  const bridgeRef = useRef<Bridge | null>(null);
  const scenes = useRef(new Map<string, string>());
  const [statuses, setStatuses] = useState<Record<string, SlotStatus>>({});
  const [currentVisualId, setCurrentVisualId] = useState<string | null>(null);

  /* Stable callbacks for a bridge that outlives every render. See `useSceneAudit` for why. */
  const latest = useRef(options);
  latest.current = options;

  const mark = useCallback((visualId: string, status: SlotStatus) => {
    setStatuses((previous) =>
      previous[visualId] === status ? previous : { ...previous, [visualId]: status },
    );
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
      };
      bridgeRef.current?.send(message);
    },
    [mark],
  );

  /* A new lesson in the same mount: the pictures are gone, the frame is not. */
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
    const send = (on: boolean): void => bridgeRef.current?.send({ type: "reduced_motion", on });
    send(query.matches);
    const onChange = (event: MediaQueryListEvent): void => send(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    bridgeRef.current?.send({ type: paused ? "pause" : "resume" });
  }, []);

  const statusOf = useCallback((visualId: string) => statuses[visualId], [statuses]);

  return { attach, draw, statusOf, currentVisualId, setPaused };
}
