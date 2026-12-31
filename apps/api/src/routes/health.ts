import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { sendProblem } from "../http/problem";
import type { LlmProvider } from "../providers/llm/base";

const OkSchema = z.object({ status: z.literal("ok") });

/** Probes are exempt from the rate limit so orchestrators never get throttled. */
const probeOptions = { schema: { response: { 200: OkSchema } }, config: { rateLimit: false } };

export function registerHealthRoutes(instance: FastifyInstance, llm: LlmProvider): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();

  app.get("/health", probeOptions, () => ({ status: "ok" as const }));

  app.get("/ready", probeOptions, (req, reply) => {
    if (!llm.isAvailable()) {
      sendProblem(reply, 503, "The teacher is not available right now.", req.id);
      return;
    }
    return { status: "ok" as const };
  });
}
