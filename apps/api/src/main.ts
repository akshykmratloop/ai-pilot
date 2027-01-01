import { loadConfig, visualMaxTokens } from "./config";
import { createLogger } from "./logger";
import { createLlmProvider } from "./providers/llm/registry";
import { buildServer } from "./server";
import { LessonStore } from "./services/lessonStore";
import { createFileLessonStore } from "./services/lessonStoreFile";
import { createLogMetricsSink, guardMetricsSink } from "./telemetry/modelMetrics";

const SWEEP_INTERVAL_MS = 30_000;

/**
 * How long a shutdown waits for queued lesson writes.
 *
 * Bounded because a stuck or locked filesystem must not hold the process open: the worst case of
 * giving up is one picture missing from a resumed class, against a deploy that never finishes.
 */
const SHUTDOWN_DRAIN_MS = 2_000;

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref();
  });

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

  /*
   * Unset = in-memory only, which is the shipped default. `createFileLessonStore` reads whatever
   * is already in the directory at construction, so a restart resumes every class that has not
   * expired — which is the whole of K8's second half.
   */
  const persistence = config.LESSON_STORE_PATH
    ? createFileLessonStore(config.LESSON_STORE_PATH, logger)
    : undefined;
  if (persistence) logger.info({ path: config.LESSON_STORE_PATH }, "lessons persist to disk");
  const store = new LessonStore(
    config.LESSON_TTL_MINUTES * 60_000,
    config.MAX_LESSONS,
    Date.now,
    logger,
    persistence,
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

  /*
   * `app.close()` FIRST, then the drain.
   *
   * Draining first would miss exactly the writes the drain exists to protect: a stream ending
   * during the close window can still emit a picture, and that is the last one of the class. The
   * timeout is what stops a stuck filesystem from holding the process open for ever.
   */
  const shutdown = (signal: string) => {
    logger.info({ signal }, "shutting down");
    clearInterval(sweeper);
    app
      .close()
      .then(() => Promise.race([store.drain(), delay(SHUTDOWN_DRAIN_MS)]))
      .then(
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
