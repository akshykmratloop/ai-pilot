import { LevelSchema, cleanText } from "@aipilot/protocol";
import { z } from "zod";

/**
 * The one place that knows a class can be resumed, and the key it is remembered under (K8).
 *
 * `sessionStorage`, not `localStorage`: a resumed class belongs to the tab it was being taught in.
 * Another tab opening the same topic should get its own lesson, and a closed tab should not leave
 * a class waiting weeks for someone to come back to it.
 */

const KEY = "aria.lesson";

/**
 * What has to match before a stored class is resumed.
 *
 * `topic` and `level` are part of it so that starting a DIFFERENT topic in the same tab does not
 * resume the old class. `lang` deliberately is NOT: the stored language wins over the URL, so a
 * class switched to Hindi mid-way must still resume when the link still says `?lang=en`.
 *
 * `style` is not part of it either, and that one is a money decision rather than a preference: the
 * launcher's choice can be `auto` while the class was taught in a resolved style, so matching it
 * would mismatch on every reload and buy a new paid lesson each time.
 */
export const ResumePointSchema = z.object({
  lessonId: z.uuid(),
  step: z.number().int().min(0).max(20),
  topic: z.string().min(1).max(200),
  level: LevelSchema,
});
export type ResumePoint = z.infer<typeof ResumePointSchema>;

/**
 * Every read and write is wrapped, because `sessionStorage` THROWS rather than returning null in
 * a private window and with site data blocked — and a class that cannot be remembered must still
 * be taught.
 */
function safely<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

export function rememberLesson(point: ResumePoint): void {
  safely(() => window.sessionStorage.setItem(KEY, JSON.stringify(point)));
}

export function forgetLesson(): void {
  safely(() => window.sessionStorage.removeItem(KEY));
}

/**
 * The stored point, or null.
 *
 * Parsed through Zod and never `JSON.parse as T`: another tab on the same origin can write this
 * key, so it is untrusted input like any other. A malformed value resumes nothing rather than
 * putting a bad id into a request.
 */
export function recallLesson(): ResumePoint | null {
  const raw = safely(() => window.sessionStorage.getItem(KEY));
  if (!raw) return null;
  const parsed = safely(() => ResumePointSchema.safeParse(JSON.parse(raw)));
  return parsed?.success ? parsed.data : null;
}

/**
 * Whether the stored class is the one being asked for.
 *
 * The topic is compared as `cleanText(topic)`, never raw. `plan_started.topic` comes back through
 * `boundedText`, which normalises to NFC, collapses whitespace and trims, while the screen's prop
 * is the raw URL value — so comparing them directly would mismatch FOREVER for any topic the
 * sanitizer changes (a double space, a trailing space, non-NFC Devanagari) and buy a new paid
 * lesson on every single reload. That is a silent money bug, which is why it has its own tests.
 */
export function matchesLesson(point: ResumePoint, topic: string, level: string): boolean {
  return point.topic === cleanText(topic) && point.level === level;
}
