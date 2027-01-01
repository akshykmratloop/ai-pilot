import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import {
  AskQuestionRequestSchema,
  CreateLessonRequestSchema,
  RepairVisualRequestSchema,
  RestyleVisualRequestSchema,
  strings,
} from "@aipilot/protocol";
import type { RouteLimits } from "../config";
import { sendProblem } from "../http/problem";
import { openSseStream } from "../http/sse";
import { lessonSnapshot } from "../services/lessonSnapshot";
import { createLessonEvents, type LessonDeps } from "../services/lessonService";
import { LessonNotFoundError } from "../services/lessonStore";
import { answerQuestionEvents } from "../services/questionService";
import { repairVisualEvents } from "../services/repairService";
import { restyleVisualEvents } from "../services/restyleService";
import { startLessonTiming } from "../telemetry/timing";
import {
  LESSON_GONE,
  LessonParamsSchema,
  lessonExists,
  pipeEvents,
  storedLang,
} from "./lessonHelpers";

const RepairParamsSchema = z.object({
  id: z.uuid(),
  index: z.coerce.number().int().min(0).max(20),
});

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

  /**
   * `GET /v1/lessons/:id` — the class this student was already in (K8).
   *
   * No `isAvailable()` guard, unlike every route beside it: a replay makes no model call, so a 503
   * here would refuse to hand back a class that is sitting in memory. It is the one lesson route
   * that costs nothing, which is the whole point — a browser reload used to buy a second lesson.
   */
  app.get(
    "/v1/lessons/:id",
    { schema: { params: LessonParamsSchema }, config: limit(limits.lesson) },
    async (req, reply) => {
      try {
        return lessonSnapshot(deps.store, req.params.id);
      } catch (error) {
        if (error instanceof LessonNotFoundError) {
          return sendProblem(reply, 404, LESSON_GONE, req.id);
        }
        throw error;
      }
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
      if (!lessonExists(deps, id)) return sendProblem(reply, 404, LESSON_GONE, req.id);
      const stream = openSseStream(reply);
      const events = answerQuestionEvents(deps, id, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id, lang, id);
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
      if (!lessonExists(deps, id)) return sendProblem(reply, 404, LESSON_GONE, req.id);
      if (!deps.store.findItem(id, req.body.visualId))
        return sendProblem(reply, 404, strings(lang).api.visualGone, req.id);
      const stream = openSseStream(reply);
      const events = repairVisualEvents(deps, id, index, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id, lang, id);
    },
  );

  /**
   * Draw this step again in another style (E4's click path).
   *
   * Beside the repair route it mirrors, with the same params and the same three guards in the same
   * order: an unavailable teacher is a 503 whatever the lesson's state, a missing lesson or a
   * picture this lesson does not hold is a 404, and only then is an SSE response committed to.
   *
   * The `visualId` guard is a tightening, not a loosening: until the store kept board items, a
   * client could name any id at all and be handed a redraw of a real step.
   */
  app.post(
    "/v1/lessons/:id/steps/:index/restyle",
    {
      schema: { params: RepairParamsSchema, body: RestyleVisualRequestSchema },
      config: limit(limits.restyle),
    },
    async (req, reply) => {
      const { id, index } = req.params;
      const lang = storedLang(deps, id);
      if (!deps.llm.isAvailable())
        return sendProblem(reply, 503, strings(lang).api.teacherUnavailable, req.id);
      if (!lessonExists(deps, id)) return sendProblem(reply, 404, LESSON_GONE, req.id);
      if (!deps.store.findItem(id, req.body.visualId))
        return sendProblem(reply, 404, strings(lang).api.visualGone, req.id);
      const stream = openSseStream(reply);
      const events = restyleVisualEvents(deps, id, index, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id, lang, id);
    },
  );
}
