import { loadConfig, visualMaxTokens } from "./config";
import { createLogger } from "./logger";
import { createLlmProvider } from "./providers/llm/registry";
import { buildServer } from "./server";
import { LessonStore } from "./services/lessonStore";
import { createLogMetricsSink, guardMetricsSink } from "./telemetry/modelMetrics";

const SWEEP_INTERVAL_MS = 30_000;

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const logger = createLogger(config.LOG_LEVEL);

  const metrics =
    config.MODEL_METRICS === "off"
      ? undefined
      : guardMetricsSink(createLogMetricsSink(logger), logger);
  const llm = createLlmProvider(config.LLM_PROVIDER, process.env, {
    log: logger,
    ...(metrics ? { metrics } : {}),
  });
  if (!llm.isAvailable()) {
    logger.warn({ provider: config.LLM_PROVIDER }, "LLM provider unavailable; lessons return 503");
  }

  const store = new LessonStore(
    config.LESSON_TTL_MINUTES * 60_000,
    config.MAX_LESSONS,
    Date.now,
    logger,
  );
  const deps = {
    llm,
    store,
    log: logger,
    visualConcurrency: config.VISUAL_CONCURRENCY,
    visualMaxTokens: visualMaxTokens(config),
    plannerLineMaxBytes: config.PLANNER_LINE_MAX_BYTES,
    step0HedgeMs: config.STEP0_HEDGE_MS,
    eventsLegacy: config.EVENTS_LEGACY === "on",
  };
  const app = await buildServer(deps, config, logger);

  const sweeper = setInterval(() => store.sweep(), SWEEP_INTERVAL_MS);
  sweeper.unref();

  const shutdown = (signal: string) => {
    logger.info({ signal }, "shutting down");
    clearInterval(sweeper);
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));

  await app.listen({ port: config.PORT, host: config.HOST });
}

main().catch((error: unknown) => {
  process.stderr.write(`Fatal: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
