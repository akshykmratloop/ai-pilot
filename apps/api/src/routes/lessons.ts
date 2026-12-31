import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import {
  AskQuestionRequestSchema,
  CreateLessonRequestSchema,
  RepairVisualRequestSchema,
  strings,
  type LangCode,
  type LessonEvent,
} from "@aipilot/protocol";
import type { RouteLimits } from "../config";
import { sendProblem } from "../http/problem";
import { openSseStream, type SseStream } from "../http/sse";
import { errorCodeFor, errorEvent } from "../services/errorMapping";
import { createLessonEvents, type LessonDeps } from "../services/lessonService";
import { LessonNotFoundError } from "../services/lessonStore";
import { answerQuestionEvents } from "../services/questionService";
import { repairVisualEvents } from "../services/repairService";
import { startLessonTiming } from "../telemetry/timing";

/**
 * The one piece of student-facing API copy that stays English, and the reason it has to.
 *
 * It is sent only when the lesson could not be found — which is precisely the case where there
 * is no stored lesson whose language could be read. Putting it in the catalog would add a Hindi
 * string no code path can ever reach. Localizing it needs a request-scoped language source of its
 * own (the `aria_lang` cookie, commit 4a); until then this is honest about what it is.
 */
const LESSON_GONE = "That lesson has ended or does not exist.";

const LessonParamsSchema = z.object({ id: z.uuid() });
const RepairParamsSchema = z.object({
  id: z.uuid(),
  index: z.coerce.number().int().min(0).max(20),
});

/**
 * The language to answer a stored lesson's request in.
 *
 * Read on the 503 path, where the two sub-routes have no `lang` on their body and the lesson has
 * not been looked up yet. A missing lesson falls back to `en` rather than turning the 503 into a
 * 404: whether the teacher is available does not depend on the store, and a student who is about
 * to be told to come back later should not instead be told their lesson does not exist.
 */
function storedLang(deps: LessonDeps, id: string): LangCode {
  try {
    return deps.store.get(id).lang;
  } catch {
    return "en";
  }
}

async function pipeEvents(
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

export function registerLessonRoutes(
  instance: FastifyInstance,
  deps: LessonDeps,
  limits: RouteLimits,
): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  const limit = (max: number) => ({ rateLimit: { max, timeWindow: limits.windowMs } });

  app.post(
    "/v1/lessons",
    { schema: { body: CreateLessonRequestSchema }, config: limit(limits.lesson) },
    async (req, reply) => {
      if (!deps.llm.isAvailable())
        return sendProblem(reply, 503, strings(req.body.lang).api.teacherUnavailable, req.id);
      const stream = openSseStream(reply);
      // Created here, not inside `observe`: a generator's body does not run until the first
      // pull, so t0 taken in there would silently omit the gap before iteration starts.
      const recorder = startLessonTiming(deps.log, { visualConcurrency: deps.visualConcurrency });
      const measured: LessonDeps = {
        ...deps,
        llm: recorder.instrument(deps.llm),
        onRepair: (stepIndex) => recorder.onRepair(stepIndex),
        onPlannerLines: (result) => recorder.onPlannerLines(result),
      };
      const events = createLessonEvents(measured, req.body, stream.signal);
      await pipeEvents(
        deps,
        stream,
        recorder.observe(events, stream.signal),
        req.id,
        req.body.lang,
      );
    },
  );

  app.post(
    "/v1/lessons/:id/questions",
    {
      schema: { params: LessonParamsSchema, body: AskQuestionRequestSchema },
      config: limit(limits.question),
    },
    async (req, reply) => {
      const { id } = req.params;
      const lang = storedLang(deps, id);
      if (!deps.llm.isAvailable())
        return sendProblem(reply, 503, strings(lang).api.teacherUnavailable, req.id);
      try {
        deps.store.get(id);
      } catch (error) {
        if (error instanceof LessonNotFoundError) {
          return sendProblem(reply, 404, LESSON_GONE, req.id);
        }
        throw error;
      }
      const stream = openSseStream(reply);
      const events = answerQuestionEvents(deps, id, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id, lang);
    },
  );

  app.post(
    "/v1/lessons/:id/steps/:index/repair",
    {
      schema: { params: RepairParamsSchema, body: RepairVisualRequestSchema },
      config: limit(limits.repair),
    },
    async (req, reply) => {
      const { id, index } = req.params;
      const lang = storedLang(deps, id);
      if (!deps.llm.isAvailable())
        return sendProblem(reply, 503, strings(lang).api.teacherUnavailable, req.id);
      try {
        deps.store.get(id);
      } catch (error) {
        if (error instanceof LessonNotFoundError) {
          return sendProblem(reply, 404, LESSON_GONE, req.id);
        }
        throw error;
      }
      const stream = openSseStream(reply);
      const events = repairVisualEvents(deps, id, index, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id, lang);
    },
  );
}
