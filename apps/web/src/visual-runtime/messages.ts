import { z } from "zod";

/** Upper bound on the error text the sandbox may report; longer payloads are dropped. */
export const MAX_ERROR_MESSAGE_CHARS = 300;

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/g;

function cleanErrorText(value: string): string {
  return value.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
}

/** Messages the sandboxed document may send to the parent over the MessagePort. */
export const ChildMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({
    type: z.literal("error"),
    message: z.string().max(MAX_ERROR_MESSAGE_CHARS).transform(cleanErrorText),
  }),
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
