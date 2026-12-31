import type { StepVisual } from "@aipilot/protocol";

export interface BlackboardProps {
  /** null renders an empty chalkboard (parent shows loading / failed UI around it). */
  visual: StepVisual | null;
  /** Freezes animation inside the board while true. */
  paused?: boolean;
  /** Called (at most once per visual) when the picture throws or fails to render. */
  onRuntimeError?: (message: string) => void;
  className?: string;
}
