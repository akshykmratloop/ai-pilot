import { z } from "zod";
import { replaceControlChars } from "./controlChars";

/** Upper bound on the error text the sandbox may report; longer payloads are dropped. */
export const MAX_ERROR_MESSAGE_CHARS = 300;

function cleanErrorText(value: string): string {
  return replaceControlChars(value, " ").replace(/\s+/g, " ").trim();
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
