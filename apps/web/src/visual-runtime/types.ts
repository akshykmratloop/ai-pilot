import type { StepVisual } from "@aipilot/protocol";

export interface BlackboardProps {
  /** null renders an empty chalkboard (parent shows loading / failed UI around it). */
  visual: StepVisual | null;
  /** Freezes animation inside the board while true. */
  paused?: boolean;
  /** Called (at most once per visual) when the picture throws or fails to render. */
  onRuntimeError?: (message: string) => void;
  /**
   * Called once when the sandbox reports it has drawn. This is the only honest "the board
   * is showing something" signal: the HTML arriving over the wire is not the same event,
   * and the iframe can take seconds longer to boot.
   */
  onReady?: () => void;
  className?: string;
}
