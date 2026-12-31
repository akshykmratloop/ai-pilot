import { CATALOG } from "@aipilot/protocol";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { ProviderUnavailableError } from "../providers/llm/errors";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import { LessonStore } from "../services/lessonStore";
import { GOOD_SVG, makeDeps, structuredByName } from "../test/fixtures";
import { parseSse, startApp } from "../test/http";

/**
 * The catalog is wired, not decorative.
 *
 * `i18n.test.ts` in the protocol proves the dictionary is complete and in Devanagari. This proves
 * the other half: that a Hindi lesson's errors and fallbacks actually come out in Hindi, through
 * the real routes. Without it every string could be threaded correctly and still read English,
 * because English is the default and every other assertion in this suite is written against it.
 */

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const DEVANAGARI = /[ऀ-ॿ]/;
const NIL_ID = "00000000-0000-0000-0000-000000000000";
const HINDI_TOPIC = "प्रकाश संश्लेषण";

/** A provider whose first call fails, so the lesson ends on a kid-safe error event. */
const failingDeps = () =>
  makeDeps({
    moderation_verdict: () => {
      throw new ProviderUnavailableError("anthropic", "no key");
    },
  });

async function create(instance: FastifyInstance, payload: object) {
  return instance.inject({ method: "POST", url: "/v1/lessons", payload });
}

describe("the API answers in the lesson's language", () => {
  it("sends the Hindi kid-safe message when a Hindi lesson fails", async () => {
    app = await startApp(failingDeps());
    const res = await create(app, { topic: HINDI_TOPIC, lang: "hi" });
    const error = parseSse(res.body).find((event) => event.type === "error");
    if (error?.type !== "error") throw new Error("no error event");
    expect(error.code).toBe("provider_unavailable");
    expect(error.message).toBe(CATALOG.hi.api.kidSafe.provider_unavailable);
    expect(error.message).toMatch(DEVANAGARI);
  });

  it("keeps English for an English lesson", async () => {
    app = await startApp(failingDeps());
    const res = await create(app, { topic: "Photosynthesis" });
    const error = parseSse(res.body).find((event) => event.type === "error");
    if (error?.type !== "error") throw new Error("no error event");
    expect(error.message).toBe(CATALOG.en.api.kidSafe.provider_unavailable);
    expect(error.message).not.toMatch(DEVANAGARI);
  });

  it("sends the Hindi 503 for a Hindi request", async () => {
    app = await startApp({
      ...makeDeps(),
      llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
      store: new LessonStore(60_000),
    });
    const res = await create(app, { topic: HINDI_TOPIC, lang: "hi" });
    expect(res.statusCode).toBe(503);
    expect(res.json().detail).toBe(CATALOG.hi.api.teacherUnavailable);
    expect(res.json().detail).toMatch(DEVANAGARI);
  });

  /**
   * The 404 is the one student-facing API string that stays English — it is reachable only when
   * there is no stored lesson whose language could be read (`LESSON_GONE` in `lessons.ts` says
   * so). Pinned here so the exception stays a stated decision rather than becoming a bug report.
   */
  it("answers an unknown lesson in English, having no lesson to read a language from", async () => {
    app = await startApp();
    const res = await app.inject({
      method: "POST",
      url: `/v1/lessons/${NIL_ID}/questions`,
      payload: { question: "यह क्या है?", currentStepIndex: 0 },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().detail).not.toMatch(DEVANAGARI);
  });
});

describe("a Hindi lesson's fallback copy", () => {
  /** Lesson created, then the provider taken away, so the 503 has a stored language to read. */
  it("sends the 503 on a stored Hindi lesson in Hindi", async () => {
    const store = new LessonStore(60_000);
    app = await startApp({ ...makeDeps(), store });
    const created = await create(app, { topic: HINDI_TOPIC, lang: "hi" });
    const plan = parseSse(created.body).find((event) => event.type === "plan");
    if (plan?.type !== "plan") throw new Error("lesson did not produce a plan");
    expect(store.get(plan.plan.lessonId).lang).toBe("hi");
    await app.close();

    app = await startApp({
      ...makeDeps(),
      llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
      store,
    });
    const res = await app.inject({
      method: "POST",
      url: `/v1/lessons/${plan.plan.lessonId}/questions`,
      payload: { question: "यह क्या है?", currentStepIndex: 0 },
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().detail).toBe(CATALOG.hi.api.teacherUnavailable);
  });

  it("declines an off-topic question in Hindi", async () => {
    let verdicts = 0;
    const deps = makeDeps({
      // The topic passes, the question does not: the second verdict is the question's.
      moderation_verdict: () =>
        ++verdicts === 1
          ? { allowed: true, reason: "कक्षा के लिए ठीक है।" }
          : { allowed: false, reason: "कक्षा के लिए नहीं।" },
    });
    app = await startApp(deps);
    const created = await create(app, { topic: HINDI_TOPIC, lang: "hi" });
    const plan = parseSse(created.body).find((event) => event.type === "plan");
    if (plan?.type !== "plan") throw new Error("lesson did not produce a plan");

    const asked = await app.inject({
      method: "POST",
      url: `/v1/lessons/${plan.plan.lessonId}/questions`,
      payload: { question: "यह क्या है?", currentStepIndex: 0 },
    });
    const answer = parseSse(asked.body).find((event) => event.type === "answer");
    if (answer?.type !== "answer") throw new Error("no answer event");
    expect(answer.narration).toBe(CATALOG.hi.api.declineNarration);
    expect(answer.caption).toBe(CATALOG.hi.api.declineCaption);
  });

  it("names a failed step's picture in Hindi", async () => {
    // The same fixture `lessonService.test.ts` uses to fail one picture: a fetch the lint
    // rejects, so the step degrades to a fallback card instead of killing the lesson.
    const deps = makeDeps({}, () => "<script>fetch('/x')</script>");
    app = await startApp(deps);
    const res = await create(app, { topic: HINDI_TOPIC, lang: "hi" });
    const failed = parseSse(res.body).find((event) => event.type === "board_item_failed");
    if (failed?.type !== "board_item_failed") throw new Error("no failure event");
    expect(failed.reason).toBe(CATALOG.hi.api.stepVisualFailed);
  });
});
