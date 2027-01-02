import type { VisualKind } from "@aipilot/protocol";
import { z } from "zod";

const RouteLimit = z.coerce.number().int().min(1).max(10_000);
/** A picture's output ceiling. The floor is low enough to be wrong and fail loudly, not silently. */
const VisualTokens = z.coerce.number().int().min(500).max(16_000);

const AppEnvSchema = z.object({
  LLM_PROVIDER: z.string().min(1).default("anthropic"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default("0.0.0.0"),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).max(10_000).default(20),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3_600_000).default(60_000),
  // One limit per route, because the routes cost wildly different amounts. A lesson is
  // ~20 model calls; a question or a repair is one. A single global number has to be set
  // for the cheapest route and then leaves the expensive one unguarded.
  LESSON_RATE_LIMIT_PER_MIN: RouteLimit.default(10),
  QUESTION_RATE_LIMIT_PER_MIN: RouteLimit.default(60),
  REPAIR_RATE_LIMIT_PER_MIN: RouteLimit.default(20),
  // The tightest of the four. A switch re-plans the rest of the class — a planner call plus a
  // picture per remaining step — so it costs nearly as much as a new lesson, and unlike a new
  // lesson a student has no reason to want more than a handful of them in a minute.
  LANGUAGE_RATE_LIMIT_PER_MIN: RouteLimit.default(5),
  // One picture, one call — the same shape as a repair. Lower than the repair limit because a
  // repair is automatic and a restyle is a deliberate click: a student exploring looks at a
  // picture between picks, and ten a minute is already faster than anyone reads a board.
  RESTYLE_RATE_LIMIT_PER_MIN: RouteLimit.default(10),
  MAX_BODY_BYTES: z.coerce.number().int().min(1024).max(1_048_576).default(8192),
  /*
   * How many classes are held at once — and, since task 1.12, how much memory that is.
   *
   * A stored lesson now keeps its pictures so a reload can put them back, and a picture is an
   * HTML document capped at `MAX_VISUAL_HTML_CHARS` (120,000). Worst case is 12 items ≈ 1.4 MB
   * per lesson against ~10 KB before, so 500 is ~700 MB of resident memory in the worst case and
   * ~480 MB at the realistic 8 planned pictures. This applies whether or not `LESSON_STORE_PATH`
   * is set: the resume response is served from memory either way.
   *
   * The default is deliberately unchanged. Lower it if the deployment's memory is tighter than
   * that; changing it here as a side effect of adding persistence is how a deployment that was
   * sized for the old number gets surprised by the new one.
   */
  MAX_LESSONS: z.coerce.number().int().min(1).max(100_000).default(500),
  LESSON_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(120),
  /*
   * Where lessons are kept so they survive a restart (K8). **No default, on purpose.**
   *
   * Defaulting it would start writing student-derived lesson text — the topic is the student's
   * own words — to disk in every clone of a public repository. Unset means nothing is written and
   * no directory is created, so the feature has a real kill switch; what it does NOT switch off
   * is the memory above, because the resume response is served from memory either way.
   *
   * Point it outside a synced folder. Under OneDrive or Dropbox a `rename` over an existing file
   * can fail with EPERM while the sync client or an AV scanner holds it; the store warns and
   * carries on, but the class then has no copy on disk, which is the thing this is for.
   */
  LESSON_STORE_PATH: z.string().min(1).optional(),
  // Every step of a plan draws at once: the schema caps a plan at 8 steps, so 8 means no
  // second wave. A lower number makes the last steps wait for the first ones to finish.
  VISUAL_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(8),
  /*
   * One ceiling per picture kind, because 8000 for all three was a number chosen for the
   * largest and then paid for by every svg. The figures are §3.9's.
   *
   * Lowering svg from 8000 to 3500 is the single riskiest change in the quality floor: a
   * picture cut off at the ceiling is a broken picture, which is K3 exactly. That is why a
   * truncation is counted per kind rather than trusted not to happen.
   */
  VISUAL_MAX_TOKENS_SVG: VisualTokens.default(3500),
  VISUAL_MAX_TOKENS_CANVAS: VisualTokens.default(5000),
  VISUAL_MAX_TOKENS_THREE: VisualTokens.default(6000),
  /*
   * Which producer draws a picture (§3.1's kill switch).
   *
   * `html` stays the default until the 1.8a quality gate passes, which is §3.9's approved
   * behaviour and not a hedge: the HTML path draws every picture the product currently produces,
   * and SceneScript adherence is §9's headline risk with the only measured prior art at 9–28%.
   * This slice does not flip it. `produceVisual` is the single place that reads it.
   */
  VISUAL_FORMAT: z.enum(["scene", "html"]).default("html"),
  /*
   * §3.9's scene ceiling. One number, not three: a scene has no `VisualKind`, because the engine
   * decides how it is drawn from the preset. 1200 against the HTML path's 3500–6000 is the whole
   * speed claim — a scene is hypothesised at 150–350 tokens — and, like those, a scene cut off at
   * its ceiling is a broken scene, so `sceneBudget` counts the truncation rather than trusting it
   * not to happen.
   */
  VISUAL_MAX_TOKENS_SCENE: VisualTokens.default(1200),
  // A planner line is one JSON step. 8000 leaves room for a long Devanagari narration while
  // still bounding a model that emits no newline at all, which would otherwise grow the
  // read buffer until the process died.
  PLANNER_LINE_MAX_BYTES: z.coerce.number().int().min(1_000).max(65_536).default(8_000),
  // How long after `plan_started` step 0's picture may take before a second call races it
  // (§3.3). 0 disables the hedge; it is the whole of the extra spend this feature can cause.
  STEP0_HEDGE_MS: z.coerce.number().int().min(0).max(60_000).default(6_000),
  // Off makes the registry build no metering decorator at all, so a run with metering
  // disabled is not a run with a silent sink.
  MODEL_METRICS: z.enum(["off", "log"]).default("log"),
  // Emits the retired `step_visual*` events alongside `board_item*` for one release, so a
  // client built against the old names keeps working. Default off: after the switchover no
  // consumer in this repo reads them, and emitting events nobody reads is dead weight on the
  // wire. Retired with `legacyEvents.ts` in task 1.9. An enum, not a boolean, because this app
  // has no boolean env flag anywhere — `MODEL_METRICS` above is the precedent.
  EVENTS_LEGACY: z.enum(["off", "on"]).default("off"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

export type AppConfig = z.infer<typeof AppEnvSchema>;

/** What the routes need from the config, so route files never read the whole app config. */
export interface RouteLimits {
  lesson: number;
  question: number;
  repair: number;
  language: number;
  restyle: number;
  windowMs: number;
}

/** Output ceilings per picture kind, so no service file reads the whole app config. */
export function visualMaxTokens(config: AppConfig): Record<VisualKind, number> {
  return {
    svg: config.VISUAL_MAX_TOKENS_SVG,
    canvas: config.VISUAL_MAX_TOKENS_CANVAS,
    three: config.VISUAL_MAX_TOKENS_THREE,
  };
}

export function routeLimits(config: AppConfig): RouteLimits {
  return {
    lesson: config.LESSON_RATE_LIMIT_PER_MIN,
    question: config.QUESTION_RATE_LIMIT_PER_MIN,
    repair: config.REPAIR_RATE_LIMIT_PER_MIN,
    language: config.LANGUAGE_RATE_LIMIT_PER_MIN,
    restyle: config.RESTYLE_RATE_LIMIT_PER_MIN,
    windowMs: config.RATE_LIMIT_WINDOW_MS,
  };
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  return AppEnvSchema.parse(env);
}
