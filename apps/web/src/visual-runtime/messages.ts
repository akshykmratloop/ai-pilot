import { z } from "zod";
import { MAX_AUDIT_DETAIL_CHARS, MAX_AUDIT_VIOLATIONS } from "./audit";
import { replaceControlChars } from "./controlChars";

/** Upper bound on the error text the sandbox may report; longer payloads are dropped. */
export const MAX_ERROR_MESSAGE_CHARS = 300;

function cleanErrorText(value: string): string {
  return replaceControlChars(value, " ").replace(/\s+/g, " ").trim();
}

/**
 * One rendered text node as the frame measured it.
 *
 * Every field is bounded, because this crosses a trust boundary: the model wrote the label that
 * `text` echoes, and the numbers come from a document it controls. `.finite()` matters — a
 * `NaN` or `Infinity` scale would silently pass every comparison the audit makes.
 */
const TextMeasurementSchema = z.object({
  text: z.string().max(MAX_AUDIT_DETAIL_CHARS).transform(cleanErrorText),
  fontSizeUnits: z.number().finite().min(0).max(10_000),
  widthPx: z.number().finite().min(0).max(100_000),
  tofuWidthPx: z.number().finite().min(0).max(100_000).nullable(),
});

/**
 * What the frame measured about the picture it drew (§3.7).
 *
 * Measurements, not verdicts. The frame can only see `getCTM()`, `getBBox()` and `measureText()`;
 * the level, the language and the labels the plan asked for are the PARENT's knowledge, so the
 * rules are evaluated there, once, in `audit.ts`. The alternative — the frame deciding — needs a
 * second copy of every threshold inside an untestable script string, which is how two copies of
 * a rule drift apart.
 */
const AuditReportSchema = z.object({
  scale: z.number().finite().min(0).max(1_000),
  renderedNodes: z.number().int().min(0).max(100_000),
  langAttribute: z.string().max(MAX_AUDIT_DETAIL_CHARS).nullable(),
  texts: z.array(TextMeasurementSchema).max(MAX_AUDIT_VIOLATIONS),
});
export type AuditReport = z.infer<typeof AuditReportSchema>;

/** Messages the sandboxed document may send to the parent over the MessagePort. */
export const ChildMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({
    type: z.literal("error"),
    message: z.string().max(MAX_ERROR_MESSAGE_CHARS).transform(cleanErrorText),
  }),
  z.object({ type: z.literal("audit"), report: AuditReportSchema }),
]);
export type ChildMessage = z.infer<typeof ChildMessageSchema>;

/** Messages the parent sends into the sandbox. */
export const ParentMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("pause") }),
  z.object({ type: z.literal("resume") }),
]);
export type ParentMessage = z.infer<typeof ParentMessageSchema>;

/** Returns the validated message or `null`; anything unknown, malformed or oversized is dropped. */
export function parseChildMessage(data: unknown): ChildMessage | null {
  if (typeof data !== "object" || data === null) return null;
  const result = ChildMessageSchema.safeParse(data);
  return result.success ? result.data : null;
}
