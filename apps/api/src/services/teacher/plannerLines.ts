import {
  LessonStepSchema,
  PlanHeaderSchema,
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

export type PlannerLine =
  | { kind: "header"; header: PlanHeader }
  | { kind: "step"; step: LessonStep }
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
  const step = LessonStepSchema.safeParse(raw);
  if (step.success) return { kind: "step", step: step.data };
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
