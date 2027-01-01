import { z } from "zod";
import type { LangCode, LessonEvent } from "@aipilot/protocol";
import type { SseStream } from "../http/sse";
import { errorCodeFor, errorEvent } from "../services/errorMapping";
import type { LessonDeps } from "../services/lessonService";
import { LessonNotFoundError } from "../services/lessonStore";

/**
 * What every lesson sub-route needs: the id, the language to fail in, and the piping.
 *
 * Extracted when the language route arrived, because `lessons.ts` was at 160 of its 200 lines
 * and a fourth route would have pushed it over. The alternative — a second private copy of
 * `pipeEvents` — is how two routes end up reporting errors differently.
 */

/**
 * The one piece of student-facing API copy that stays English, and the reason it has to.
 *
 * It is sent only when the lesson could not be found — which is precisely the case where there
 * is no stored lesson whose language could be read. Putting it in the catalog would add a Hindi
 * string no code path can ever reach. Localizing it needs a request-scoped language source of its
 * own (the `aria_lang` cookie, commit 4a); until then this is honest about what it is.
 */
export const LESSON_GONE = "That lesson has ended or does not exist.";

export const LessonParamsSchema = z.object({ id: z.uuid() });

/**
 * The language to answer a stored lesson's request in.
 *
 * Read on the 503 path, where the sub-routes have no `lang` on their body and the lesson has not
 * been looked up yet. A missing lesson falls back to `en` rather than turning the 503 into a
 * 404: whether the teacher is available does not depend on the store, and a student who is about
 * to be told to come back later should not instead be told their lesson does not exist.
 */
export function storedLang(deps: LessonDeps, id: string): LangCode {
  try {
    return deps.store.get(id).lang;
  } catch {
    return "en";
  }
}

/**
 * Whether this lesson can be read at all — the guard the four sub-routes share.
 *
 * A planless record answers `false`, because `get()` throws for one: a question asked before the
 * plan exists is still "no such lesson", exactly as it was before the record opened early.
 */
export function lessonExists(deps: LessonDeps, id: string): boolean {
  try {
    deps.store.get(id);
    return true;
  } catch (error) {
    if (error instanceof LessonNotFoundError) return false;
    throw error;
  }
}

/**
 * Pipes a lesson's events to the student AND remembers its pictures (task 1.12).
 *
 * This is the one seam where every board item of every lesson route passes, which its docblock
 * above already said. Saving inside `visualGenerator` instead would keep the pictures the step-0
 * hedge deliberately throws away by `visualId`.
 *
 * `lessonId` is null for `POST /v1/lessons`, where the id does not exist until the server mints it
 * — so the helper reads it off `plan_started`, the event that carries it for exactly this reason.
 */
export async function pipeEvents(
  deps: LessonDeps,
  stream: SseStream,
  events: AsyncIterable<LessonEvent>,
  requestId: string,
  lang: LangCode,
  lessonId: string | null = null,
): Promise<void> {
  let id = lessonId;
  try {
    for await (const event of events) {
      if (event.type === "plan_started") id = event.lessonId;
      // Before the abort check, not after: a picture that finished just as the student reloaded
      // is precisely the one the resumed class needs, and the abort is what the reload looks
      // like from here.
      if (event.type === "board_item" && id !== null) deps.store.saveItem(id, event.item);
      if (stream.signal.aborted) break;
      stream.send(event);
    }
  } catch (error) {
    if (!stream.signal.aborted) {
      deps.log.warn({ err: error, requestId }, "lesson stream failed");
      stream.send(errorEvent(errorCodeFor(error), lang));
    }
  } finally {
    stream.close();
  }
}
