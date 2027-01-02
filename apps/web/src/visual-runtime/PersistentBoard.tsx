"use client";

import type { LangCode, Level, SceneBoardItem } from "@aipilot/protocol";
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { BOARD_TOKENS } from "@/design/tokens";
import { useStrings } from "@/lib/i18n";
import { SANDBOX_FLAGS } from "./Blackboard";
import { buildSceneDocument } from "./sceneDocument";
import { useIsClient } from "./useIsClient";
import { useBoardStack } from "./useBoardStack";
import { useSceneAudit } from "./useSceneAudit";

/**
 * The persistent board: ONE sandboxed frame for the whole class, drawing scenes sent over a port.
 *
 * A sibling of `Blackboard`, not a widening of it. The HTML path is the default today (§3.9) and
 * draws every picture the product currently produces, so reshaping it to also serve a renderer that
 * is still dark would risk the working path for no delivered benefit. The stage routes on the
 * `isSceneVisual` / `isHtmlVisual` pair, and **both frames share the box**: while an HTML item is on
 * stage this one stays mounted and hidden, because unmounting it for an answer visual or a repair
 * would undo the whole slice on the commonest mixed case.
 *
 * Kept to a render. The audit wiring and the staleness filter live in `useSceneAudit`, the frame's
 * lifecycle and the scene store in `useBoardStack` — the component at 150 lines would have been AT
 * the project's component cap rather than under it.
 */

const boardStyle: CSSProperties = {
  position: "relative",
  width: "100%",
  height: "100%",
  maxHeight: "100%",
  aspectRatio: "16 / 10",
  containerType: "size",
};

/** Letterboxes a 16:10 frame inside the outer box, exactly as the HTML path does. */
const frameBoxStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  margin: "auto",
  width: "min(100cqw, 160cqh)",
  height: "min(100cqh, 62.5cqw)",
  borderRadius: 16,
  overflow: "hidden",
  background: `var(--board-bg, ${BOARD_TOKENS["--board-bg"]})`,
};

const iframeStyle: CSSProperties = {
  display: "block",
  width: "100%",
  height: "100%",
  border: 0,
  background: "transparent",
};

export interface PersistentBoardProps {
  /** The scene to show, or null while the slot is pending or an HTML item is on stage. */
  item: SceneBoardItem | null;
  level: Level;
  /** The LESSON's language; each scene still carries its own, which is what the frame is told. */
  lang: LangCode;
  lessonId: string | null;
  paused?: boolean;
  /** False while another renderer owns the box; the frame stays mounted either way. */
  visible?: boolean;
  onRendered?: (visualId: string, ms: number) => void;
  onError?: (message: string) => void;
}

export function PersistentBoard({
  item,
  level,
  lang,
  lessonId,
  paused = false,
  visible = true,
  onRendered,
  onError,
}: PersistentBoardProps): React.JSX.Element {
  const copy = useStrings().classroom;

  /*
   * Built once per mount: this document holds no picture, so nothing about a scene can change it —
   * and rebuilding it is what a reboot IS. `origin` is absolute because a srcdoc frame has an
   * opaque origin and cannot resolve a relative path, which is also why it waits for the client.
   *
   * The OPENING language is captured in a ref so a mid-class switch cannot land in the dependency
   * list: the child rewrites `lang` and `dir` per scene, so the document itself never needs to
   * change for one. A ref rather than a lint suppression, because this repo allows no
   * `eslint-disable` and the rule would have been right to ask.
   */
  const isClient = useIsClient();
  const openingLang = useRef(lang);
  const srcDoc = useMemo(
    () =>
      isClient
        ? buildSceneDocument({ origin: window.location.origin, lang: openingLang.current })
        : null,
    [isClient],
  );

  /* The audit is judged against the picture on the board: the scene's own language, not the
     lesson's (R13 reads the frame's `lang` attribute), and the id of what was last sent, so a late
     report for a replaced picture is dropped rather than judged against its successor. */
  const audit = useSceneAudit({
    level,
    lang: item?.body.lang ?? lang,
    visualId: item?.visualId ?? null,
  });
  const stack = useBoardStack({
    level,
    lang,
    lessonId,
    onAudit: audit.onAudit,
    onRendered,
    onError,
  });

  const drawn = useRef<string | null>(null);
  useEffect(() => {
    if (!item || drawn.current === item.visualId) return;
    drawn.current = item.visualId;
    stack.draw(item);
  }, [item, stack]);

  useEffect(() => {
    stack.setPaused(paused);
  }, [paused, stack]);

  return (
    <div
      className="h-full w-full"
      style={{ ...boardStyle, display: visible ? undefined : "none" }}
      data-testid="persistent-board"
      data-state={item ? (stack.statusOf(item.visualId) ?? "pending") : "empty"}
    >
      <div style={frameBoxStyle}>
        {srcDoc === null ? null : (
          <iframe
            ref={stack.attach}
            sandbox={SANDBOX_FLAGS}
            srcDoc={srcDoc}
            title={copy.boardTitle}
            referrerPolicy="no-referrer"
            allow=""
            loading="eager"
            tabIndex={-1}
            style={iframeStyle}
          />
        )}
      </div>
    </div>
  );
}
