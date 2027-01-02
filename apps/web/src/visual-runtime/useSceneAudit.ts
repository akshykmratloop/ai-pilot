"use client";

import type { LangCode, Level } from "@aipilot/protocol";
import { useCallback, useEffect, useRef } from "react";
import type { AuditReport } from "./messages";
import { useBoardAudit, type BoardAudit } from "./useBoardAudit";

/**
 * The scene path's audit consumer — the first caller `useBoardAudit` has ever had.
 *
 * Measured while planning this slice: `grep useBoardAudit` across non-test sources returned only
 * its own definition, and `Blackboard.tsx` hands `createBridge` no `onAudit`, so every report the
 * sandbox has posted since the audit shipped was dropped at `bridge.ts`'s optional call. The rules,
 * the hook and the in-frame reporter were all tested and all correct; only the wire was missing,
 * which is exactly why no test caught it. The HTML path stays 1.11's to wire — see `TASKS.md`.
 *
 * Two things this adds over calling `useBoardAudit` directly, both forced by the frame living for
 * the whole class rather than for one picture.
 */
export interface SceneAuditOptions {
  level: Level;
  /**
   * The language the PICTURE was drawn in — not the lesson's.
   *
   * `useBoardAudit` already says this in its own option docs, and a persistent frame is where it
   * stops being theoretical: one frame draws a `hi` scene after an `en` one, and R13 is evaluated
   * against the `lang` attribute the frame actually carries.
   */
  lang: LangCode;
  /** The picture currently on the board; a report for anything else is stale. */
  visualId: string | null;
}

export function useSceneAudit(options: SceneAuditOptions): BoardAudit {
  /**
   * `plannedLabels: 0`, and the reasoning belongs HERE rather than in the frame.
   *
   * The frame cannot hold it: `AuditReportSchema` has no such field, because the level, the
   * language and the labels the plan asked for are the parent's knowledge. Zero is right because
   * the engine always draws labels as SVG text — §3.7 calls that impossible to miss by construction
   * — so R9's "labels planned, none rendered as text" cannot describe a scene. Comparing the
   * rendered labels against the plan's `labels[]` is R7, and 1.11 owns it.
   *
   * Left non-zero it would also FALSE-fire: a frame with no layout reports no texts at all (see
   * `frame/report.ts`), which is exactly the shape R9 is looking for.
   */
  const audit = useBoardAudit({ level: options.level, lang: options.lang, plannedLabels: 0 });

  /*
   * The bridge is created once per class and keeps the options object it was given, so a callback
   * whose identity changes with `lang` would go stale the moment the language switched — the
   * per-visual bridge on the HTML path never had to care. So the bridge gets a STABLE function and
   * the current values arrive through refs, which is the same reason `Blackboard.tsx` holds
   * `onReadyRef`/`onErrorRef`.
   */
  const evaluate = useRef(audit.onAudit);
  const current = useRef(options.visualId);

  /*
   * Synced in an effect, not during render.
   *
   * `useRef` seeds both with the right value on the first render, so the only window an effect
   * leaves is between a later commit and its effects — and nothing reads these then: `onAudit` is
   * called from a MessagePort message, which is always a separate task. Writing them during render
   * instead is what `react-doctor/no-ref-current-in-render` reports as an error, and it is right to:
   * a render that React discards or replays would still have mutated them.
   */
  useEffect(() => {
    evaluate.current = audit.onAudit;
    current.current = options.visualId;
  }, [audit.onAudit, options.visualId]);

  const onAudit = useCallback((report: AuditReport) => {
    // A report for a picture no longer on the board is dropped rather than evaluated against the
    // one that replaced it — otherwise a slow step 2 report is judged with step 3's language.
    // Reports without an id come from the HTML frame, which never had more than one picture.
    if (report.visualId !== undefined && report.visualId !== current.current) return;
    evaluate.current(report);
  }, []);

  return { onAudit, violations: audit.violations, counts: audit.counts };
}
