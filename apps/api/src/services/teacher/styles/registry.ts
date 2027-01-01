import { DEFAULT_STYLE, type StyleChoice, type StyleId } from "@aipilot/protocol";

/**
 * Turns a lesson-level choice and a step's own style into the one style a picture is drawn in.
 *
 * `"auto"` is the only case where the model's per-step pick survives, which is what makes E2
 * (the AI chooses) and E3 (per step, not per lesson) the same mechanism rather than two.
 *
 * **Where this runs matters more than what it does.** It is applied ONCE, as a step is
 * ingested — by the opener, the planner stream, a re-plan, and the two hand-built steps — and
 * the resolved value is stamped onto `step.style`. Everything downstream, `generateVisual`
 * included, trusts that field and never re-resolves. If the generator re-resolved instead,
 * a restyle would pass its chosen style in as `stepStyle` and a lesson with an explicit style
 * would override it: the student would click, watch the control spin, pay for a model call and
 * get the same picture back.
 */
export function resolveStyle(choice: StyleChoice, stepStyle: StyleId = DEFAULT_STYLE): StyleId {
  return choice === "auto" ? stepStyle : choice;
}
