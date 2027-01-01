import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import fastifyCors from "@fastify/cors";
import fastifyRateLimit from "@fastify/rate-limit";
import { serializerCompiler, validatorCompiler } from "@fastify/type-provider-zod";
import { routeLimits, type AppConfig } from "./config";
import { registerErrorHandling } from "./http/errorHandling";
import { registerHealthRoutes } from "./routes/health";
import { registerLanguageRoute } from "./routes/lessons-language";
import { registerLessonRoutes } from "./routes/lessons";
import type { LessonDeps } from "./services/lessonService";

export async function buildServer(
  deps: LessonDeps,
  config: AppConfig,
  logger: FastifyBaseLogger | false = false,
): Promise<FastifyInstance> {
  const app = Fastify({
    ...(logger ? { loggerInstance: logger } : {}),
    bodyLimit: config.MAX_BODY_BYTES,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Registered first so CORS, rate-limit and error responses all carry them.
  app.addHook("onRequest", (_req, reply, done) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "no-referrer");
    done();
  });

  await app.register(fastifyCors, {
    origin: [config.WEB_ORIGIN],
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["content-type"],
  });
  await app.register(fastifyRateLimit, {
    max: config.RATE_LIMIT_PER_MIN,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
  });

  registerErrorHandling(app, deps.log);
  registerHealthRoutes(app, deps.llm);
  registerLessonRoutes(app, deps, routeLimits(config));
  registerLanguageRoute(app, deps, routeLimits(config));

  return app;
}
