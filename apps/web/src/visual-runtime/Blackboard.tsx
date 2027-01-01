"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { BOARD_TOKENS } from "@/design/tokens";
import { useLang, useStrings } from "@/lib/i18n";
import { createBridge, type Bridge } from "./bridge";
import { prepareVisual, type PreparedVisual } from "./prepareVisual";
import type { BlackboardProps } from "./types";

/** Exactly this. Never add allow-same-origin / popups / forms / modals / top-navigation. */
export const SANDBOX_FLAGS = "allow-scripts";

/* Outer box fills its parent; `aspect-ratio` only kicks in when the parent gives no height. */
const boardStyle: CSSProperties = {
  position: "relative",
  width: "100%",
  height: "100%",
  maxHeight: "100%",
  aspectRatio: "16 / 10",
  containerType: "size",
};

/* Letterboxes a 16:10 frame inside the outer box using container-query units. */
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

function subscribeToNothing(): () => void {
  return () => {};
}

/** Hydration-safe "are we on the client" flag: DOMParser only exists in the browser. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}

export function Blackboard({
  visual,
  paused = false,
  onRuntimeError,
  onReady,
  className,
}: BlackboardProps) {
  const isClient = useIsClient();
  const copy = useStrings().classroom;
  const lang = useLang();
  const bridgeRef = useRef<Bridge | null>(null);
  const pausedRef = useRef(paused);
  const onErrorRef = useRef(onRuntimeError);
  const onReadyRef = useRef(onReady);

  const prepared = useMemo<PreparedVisual | null>(
    () => (isClient && visual ? prepareVisual(visual, window.location.origin, lang) : null),
    [isClient, visual, lang],
  );

  useEffect(() => {
    onErrorRef.current = onRuntimeError;
    onReadyRef.current = onReady;
  }, [onRuntimeError, onReady]);

  useEffect(() => {
    pausedRef.current = paused;
    bridgeRef.current?.send({ type: paused ? "pause" : "resume" });
  }, [paused]);

  useEffect(() => {
    if (prepared?.status === "rejected") onErrorRef.current?.(prepared.message);
  }, [prepared]);

  /* Ref callback with cleanup: the bridge attaches in the same task the iframe is inserted,
     so its `load` event can never be missed, and is disposed when the iframe unmounts. */
  const attachFrame = useCallback((iframe: HTMLIFrameElement | null) => {
    if (!iframe) return undefined;
    const bridge = createBridge(iframe, {
      // The sandbox's own "I have drawn" signal. It was implemented in bridge.ts and
      // discarded here, which is why anything measuring board readiness from the SSE
      // event was measuring the wire instead of the picture.
      onReady: () => onReadyRef.current?.(),
      onError: (message) => onErrorRef.current?.(message),
    });
    if (pausedRef.current) bridge.send({ type: "pause" });
    bridgeRef.current = bridge;
    return () => {
      bridge.dispose();
      if (bridgeRef.current === bridge) bridgeRef.current = null;
    };
  }, []);

  return (
    <div
      className={className}
      style={boardStyle}
      data-testid="blackboard"
      data-state={prepared?.status ?? "empty"}
    >
      <div style={frameBoxStyle}>
        {prepared?.status === "ready" ? (
          <iframe
            key={prepared.key}
            ref={attachFrame}
            sandbox={SANDBOX_FLAGS}
            srcDoc={prepared.srcDoc}
            title={copy.boardTitle}
            referrerPolicy="no-referrer"
            allow=""
            loading="eager"
            tabIndex={-1}
            style={iframeStyle}
          />
        ) : null}
      </div>
    </div>
  );
}
