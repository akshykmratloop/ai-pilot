import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import {
  AskQuestionRequestSchema,
  CreateLessonRequestSchema,
  RepairVisualRequestSchema,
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

const UNAVAILABLE = "The teacher is not available right now.";
const LessonParamsSchema = z.object({ id: z.uuid() });
const RepairParamsSchema = z.object({
  id: z.uuid(),
  index: z.coerce.number().int().min(0).max(20),
});

async function pipeEvents(
  deps: LessonDeps,
  stream: SseStream,
  events: AsyncIterable<LessonEvent>,
  requestId: string,
): Promise<void> {
  try {
    for await (const event of events) {
      if (stream.signal.aborted) break;
      stream.send(event);
    }
  } catch (error) {
    if (!stream.signal.aborted) {
      deps.log.warn({ err: error, requestId }, "lesson stream failed");
      stream.send(errorEvent(errorCodeFor(error)));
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
      if (!deps.llm.isAvailable()) return sendProblem(reply, 503, UNAVAILABLE, req.id);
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
      await pipeEvents(deps, stream, recorder.observe(events, stream.signal), req.id);
    },
  );

  app.post(
    "/v1/lessons/:id/questions",
    {
      schema: { params: LessonParamsSchema, body: AskQuestionRequestSchema },
      config: limit(limits.question),
    },
    async (req, reply) => {
      if (!deps.llm.isAvailable()) return sendProblem(reply, 503, UNAVAILABLE, req.id);
      const { id } = req.params;
      try {
        deps.store.get(id);
      } catch (error) {
        if (error instanceof LessonNotFoundError) {
          return sendProblem(reply, 404, "That lesson has ended or does not exist.", req.id);
        }
        throw error;
      }
      const stream = openSseStream(reply);
      const events = answerQuestionEvents(deps, id, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id);
    },
  );

  app.post(
    "/v1/lessons/:id/steps/:index/repair",
    {
      schema: { params: RepairParamsSchema, body: RepairVisualRequestSchema },
      config: limit(limits.repair),
    },
    async (req, reply) => {
      if (!deps.llm.isAvailable()) return sendProblem(reply, 503, UNAVAILABLE, req.id);
      const { id, index } = req.params;
      try {
        deps.store.get(id);
      } catch (error) {
        if (error instanceof LessonNotFoundError) {
          return sendProblem(reply, 404, "That lesson has ended or does not exist.", req.id);
        }
        throw error;
      }
      const stream = openSseStream(reply);
      const events = repairVisualEvents(deps, id, index, req.body, stream.signal);
      await pipeEvents(deps, stream, events, req.id);
    },
  );
}
