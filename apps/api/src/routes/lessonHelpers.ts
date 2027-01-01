import { z } from "zod";
import type { LangCode, LessonEvent } from "@aipilot/protocol";
import type { SseStream } from "../http/sse";
import { errorCodeFor, errorEvent } from "../services/errorMapping";
import type { LessonDeps } from "../services/lessonService";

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

export async function pipeEvents(
  deps: LessonDeps,
  stream: SseStream,
  events: AsyncIterable<LessonEvent>,
  requestId: string,
  lang: LangCode,
): Promise<void> {
  try {
    for await (const event of events) {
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
