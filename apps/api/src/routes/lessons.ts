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
import { createLessonEvents, type LessonDeps } from "../services/lessonService";
import { LessonNotFoundError } from "../services/lessonStore";
import { answerQuestionEvents } from "../services/questionService";
import { repairVisualEvents } from "../services/repairService";
import { restyleVisualEvents } from "../services/restyleService";
import { startLessonTiming } from "../telemetry/timing";
import { LESSON_GONE, LessonParamsSchema, pipeEvents, storedLang } from "./lessonHelpers";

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

  /**
   * Draw this step again in another style (E4's click path).
   *
   * Beside the repair route it mirrors, with the same params and the same two guards in the same
   * order: an unavailable teacher is a 503 whatever the lesson's state, a missing lesson is a
   * 404, and only then is an SSE response committed to.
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
      try {
        deps.store.get(id);
      } catch (error) {
        if (error instanceof LessonNotFoundError) {
          return sendProblem(reply, 404, LESSON_GONE, req.id);
        }
        throw error;
      }
      const stream = openSseStream(reply);
      const events = restyleVisualEvents(deps, id, index, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id, lang);
    },
  );
}
