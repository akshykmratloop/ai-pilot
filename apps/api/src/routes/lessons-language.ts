import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ChangeLanguageRequestSchema, strings } from "@aipilot/protocol";
import type { RouteLimits } from "../config";
import { sendProblem } from "../http/problem";
import { openSseStream } from "../http/sse";
import type { LessonDeps } from "../services/lessonService";
import { LessonNotFoundError } from "../services/lessonStore";
import { replanFromEvents } from "../services/teacher/replanFrom";
import { LESSON_GONE, LessonParamsSchema, pipeEvents, storedLang } from "./lessonHelpers";

/**
 * `POST /v1/lessons/:id/language` — teach the rest of this class in another language (C4).
 *
 * Its own file rather than a fourth route in `lessons.ts`, which was already at 160 of its 200
 * lines. The three checks before the stream opens are in the same order as the other sub-routes
 * on purpose: an unavailable teacher is a 503 whatever the lesson's state, a missing lesson is a
 * 404, and only then is an SSE response committed to — once the stream is open the status code
 * has already been sent and every later failure can only be an `error` event.
 */
export function registerLanguageRoute(
  instance: FastifyInstance,
  deps: LessonDeps,
  limits: RouteLimits,
): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();

  app.post(
    "/v1/lessons/:id/language",
    {
      schema: { params: LessonParamsSchema, body: ChangeLanguageRequestSchema },
      // The tightest limit of the four: a switch re-plans the remainder of the class, so it
      // costs a planner call plus a picture per remaining step.
      config: { rateLimit: { max: limits.language, timeWindow: limits.windowMs } },
    },
    async (req, reply) => {
      const { id } = req.params;
      /**
       * The language the lesson is in NOW, not the one being switched to. A 503 means nothing
       * was switched, so it has to be said in the language the student is still being taught in.
       */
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
      const events = replanFromEvents(deps, id, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id, lang);
    },
  );
}
