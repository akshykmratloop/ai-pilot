import {
  LessonStepSchema,
  PlanHeaderSchema,
  StyleIdSchema,
  graphemeCount,
  type LessonStep,
  type PlanHeader,
} from "@aipilot/protocol";
import type { z } from "zod";
import { STEP_FIELDS, type StepField } from "./prompts/planner";

/**
 * Reading a planner's NDJSON, with no model call and no logging: every decision here is a
 * pure function of one line, so each case can be tested without a provider.
 *
 * Tolerance is the whole point. A line that will not parse is CLASSIFIED, never thrown: a
 * class with four good steps is worth more than no class at all, and one malformed line
 * killing the lesson is the failure this task exists to remove.
 */

/** What a line's `style` or `labels` cost us, when the schema's fallback had to fire. */
export type Degraded = "style" | "labels";

export type PlannerLine =
  | { kind: "header"; header: PlanHeader }
  | { kind: "step"; step: LessonStep; degraded: readonly Degraded[] }
  /** The right shape at the wrong size — the one failure worth asking again for. */
  | { kind: "retry"; fields: readonly StepField[] }
  /** Unusable. `paths` are schema field names, never the line's content. */
  | { kind: "skip"; paths: readonly string[] };

const isStepField = (name: string): name is StepField =>
  STEP_FIELDS.some((field) => field === name);

/** Zod paths are `(string | number | symbol)[]`; only our own field names are kept. */
function lengthFields(error: z.ZodError): readonly StepField[] | null {
  const fields: StepField[] = [];
  for (const issue of error.issues) {
    if (issue.code !== "too_big" && issue.code !== "too_small") return null;
    const [head] = issue.path;
    if (typeof head === "string" && isStepField(head) && !fields.includes(head)) {
      fields.push(head);
    }
  }
  // Every issue was a bound, but none named a field a retry prompt could mention — an
  // out-of-range `index`, for instance, which asking again would not fix.
  return fields.length > 0 ? fields : null;
}

function pathsOf(error: z.ZodError): readonly string[] {
  const paths = error.issues.map((issue) => issue.path.map(String).join(".") || "(root)");
  return [...new Set(paths)];
}

const MAX_LABELS = 8;
const MAX_LABEL_GRAPHEMES = 28;

/**
 * Rescues a near-miss style before the schema's `.catch()` swallows it.
 *
 * `"flat-vector"` and `"Flat_Vector"` are formatting slips, not choices — defaulting them would
 * throw away a style the model did pick, and counting them as model failures would measure our
 * own punctuation. So normalise first, then count only what is still unknown. An ABSENT style is
 * not a failure either: the model is allowed to leave it out.
 */
function normaliseStyle(raw: Record<string, unknown>): Degraded | null {
  const value = raw.style;
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return "style";
  if (StyleIdSchema.safeParse(value).success) return null;
  const normalised = value.trim().toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
  if (StyleIdSchema.safeParse(normalised).success) {
    raw.style = normalised;
    return null;
  }
  return "style";
}

/**
 * Trims the label list into the schema's bounds rather than letting it collapse.
 *
 * `labels` is `z.array(...).max(8).catch([])`, and a `.catch` on an array fires for the WHOLE
 * array: one over-long entry or a ninth item would empty the list, and the visual prompt — told
 * to label only what the list names — would then draw nothing labelled at all. Dropping the one
 * bad entry, or the ninth, keeps the other seven doing their job.
 *
 * Length is measured in graphemes because that is the unit `boundedText` enforces; Devanagari
 * averages well over one code point per visible character, so a code-unit count would quietly
 * cost Hindi labels a third of their budget.
 */
function normaliseLabels(raw: Record<string, unknown>): Degraded | null {
  const value = raw.labels;
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) return "labels";
  const strings = value.filter((entry): entry is string => typeof entry === "string");
  const cleaned = strings.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
  const withinBounds = cleaned.filter((entry) => graphemeCount(entry) <= MAX_LABEL_GRAPHEMES);
  raw.labels = withinBounds.slice(0, MAX_LABELS);
  // Only a non-string entry is the model misunderstanding the field. Trimming a long label or a
  // ninth one is us tidying up, and a counter that fired for it would measure nothing useful.
  return strings.length === value.length ? null : "labels";
}

/** Normalises in place, on a copy, so a rescue never mutates the caller's parsed JSON. */
function normalised(raw: unknown): { value: unknown; degraded: readonly Degraded[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { value: raw, degraded: [] };
  }
  const copy = { ...(raw as Record<string, unknown>) };
  const degraded = [normaliseStyle(copy), normaliseLabels(copy)].filter(
    (entry): entry is Degraded => entry !== null,
  );
  return { value: copy, degraded };
}

/**
 * Step first, header second: seven lines in eight are steps, and the two shapes cannot be
 * confused — a step carries no `summary` and a header carries no `index`, so each fails the
 * other's schema on a missing field rather than on a length.
 */
export function parseLine(line: string): PlannerLine {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    // Half a line of prose or a stray markdown fence. A typed skip, not an exception.
    return { kind: "skip", paths: ["(not json)"] };
  }
  const { value, degraded } = normalised(raw);
  const step = LessonStepSchema.safeParse(value);
  if (step.success) return { kind: "step", step: step.data, degraded };
  const header = PlanHeaderSchema.safeParse(raw);
  if (header.success) return { kind: "header", header: header.data };
  const fields = lengthFields(step.error);
  if (fields !== null) return { kind: "retry", fields };
  return { kind: "skip", paths: pathsOf(step.error) };
}

export interface TakenLines {
  readonly lines: readonly string[];
  readonly rest: string;
  /** The unterminated tail passed the cap and was dropped; count it as one skipped line. */
  readonly overflow: boolean;
}

/**
 * Splits a growing buffer into closed lines. `maxBytes` caps the unterminated tail: a model
 * that emits no newline at all would otherwise grow this buffer until the process died.
 */
export function takeLines(buffer: string, maxBytes: number): TakenLines {
  const parts = buffer.split("\n");
  const rest = parts.pop() ?? "";
  const lines = parts.map((line) => line.trim()).filter((line) => line.length > 0);
  if (rest.length > maxBytes) return { lines, rest: "", overflow: true };
  return { lines, rest, overflow: false };
}
