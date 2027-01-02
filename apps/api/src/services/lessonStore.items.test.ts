import {
  LessonPlanSchema,
  MAX_STORED_ITEMS,
  isHtmlVisual,
  type BoardItem,
} from "@aipilot/protocol";
import { describe, expect, it, vi } from "vitest";
import { PLAN_HEADER, PLAN_STEPS } from "../test/fixtures";
import { LessonNotFoundError, LessonStore } from "./lessonStore";

/**
 * The store remembers pictures (task 1.12, requirement K8).
 *
 * **The first test in this file is a regression test for a defect the plan review caught before any
 * code existed**, and it stays first for that reason. `store.save()` runs when the PLANNER closes;
 * step 0's picture is drawn by the opener and arrives seconds earlier. A `saveItem` that needed a
 * saved lesson would therefore have dropped the first picture a student ever sees — silently, and a
 * resumed class would have shown it as a spinner for ever. `open()` at `plan_started` is the fix,
 * and `save()` filling the open record rather than replacing it is the other half.
 */

const plan = (id: string) =>
  LessonPlanSchema.parse({
    ...PLAN_HEADER,
    lessonId: id,
    topic: "Photosynthesis",
    steps: PLAN_STEPS.map((s, index) => ({ ...s, index })),
  });

const ID = (n: number) => `6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b${String(n).padStart(2, "0")}`;
const VISUAL = (n: number) => `9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c${String(n).padStart(2, "0")}`;

function item(overrides: Partial<BoardItem> = {}): BoardItem {
  return {
    visualId: VISUAL(1),
    stepIndex: 0,
    origin: "plan",
    lang: "en",
    style: "flat_vector",
    body: { format: "html", kind: "svg", html: "<svg/>" },
    ...overrides,
  };
}

/** A store with an open (planless) record, as `plan_started` leaves it. */
function opened(id = ID(1)) {
  const store = new LessonStore(10_000);
  store.open(id, "primary", "en", "auto");
  return store;
}

describe("a picture drawn before the plan closes", () => {
  it("is kept, and is still there after the plan arrives", () => {
    const store = opened();
    store.saveItem(ID(1), item());

    // Before the plan there is nothing to resume, so the lesson still reads as absent...
    expect(() => store.get(ID(1))).toThrow(LessonNotFoundError);
    // ...and the picture is kept anyway. This is the whole defect.
    store.save(plan(ID(1)), "primary", "en", "auto");
    expect(store.get(ID(1)).items).toHaveLength(1);
    expect(store.get(ID(1)).items[0]?.visualId).toBe(VISUAL(1));
  });

  it("does not make the lesson readable before its plan exists", () => {
    const store = opened();
    store.saveItem(ID(1), item());
    expect(() => store.get(ID(1))).toThrow(LessonNotFoundError);
  });

  it("keeps the question history too when the plan arrives", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.recordExchange(ID(1), {
      question: "Why green?",
      answer: "Chlorophyll.",
      caption: "Chlorophyll is green",
      visualBrief: null,
    });
    // A second `save` for the same lesson must not wipe the class's conversation.
    store.save(plan(ID(1)), "primary", "en", "auto");
    expect(store.get(ID(1)).history).toHaveLength(1);
  });
});

describe("saveItem", () => {
  it("logs rather than vanishing when the lesson is not there at all", () => {
    const warn = vi.fn();
    const store = new LessonStore(10_000, 500, Date.now, { warn });
    store.saveItem(ID(9), item());
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("replaces a picture that reuses a visualId, because that is a repair", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(
      ID(1),
      item({ body: { format: "html", kind: "svg", html: "<svg>first</svg>" } }),
    );
    store.saveItem(
      ID(1),
      item({ body: { format: "html", kind: "svg", html: "<svg>fixed</svg>" } }),
    );

    const items = store.get(ID(1)).items;
    expect(items).toHaveLength(1);
    const stored = items[0];
    // Narrowed rather than asserted through: `body` is a two-member union since 1.8a, and reaching
    // for `.html` without the guard is the compile error that kept CI red.
    expect(stored !== undefined && isHtmlVisual(stored) && stored.body.html).toBe(
      "<svg>fixed</svg>",
    );
  });

  it("replaces a picture for the same step and origin, because that is a restyle", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item({ visualId: VISUAL(1) }));
    store.saveItem(ID(1), item({ visualId: VISUAL(2), style: "doodle" }));

    const items = store.get(ID(1)).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.style).toBe("doodle");
  });

  it("keeps one picture per answer, because a class may ask many questions", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item({ visualId: VISUAL(1), origin: "talk", stepIndex: 1 }));
    store.saveItem(ID(1), item({ visualId: VISUAL(2), origin: "talk", stepIndex: 1 }));

    expect(store.get(ID(1)).items).toHaveLength(2);
  });
});

describe("at the item cap", () => {
  /**
   * The incoming picture always wins.
   *
   * Dropping it would be the one outcome this task must not produce: a repair and a restyle both
   * resolve the `visualId` the client sends against the store, so a record that refused the
   * newest item would make the picture the student is LOOKING AT un-repairable — its crash would
   * get a fallback card instead of its one redraw.
   */
  function full(store: LessonStore) {
    for (let i = 0; i < MAX_STORED_ITEMS; i += 1) {
      store.saveItem(ID(1), item({ visualId: VISUAL(i + 1), origin: "talk", stepIndex: 1 }));
    }
  }

  it("evicts the oldest answer picture and keeps the newest", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    full(store);
    store.saveItem(ID(1), item({ visualId: VISUAL(99), origin: "talk", stepIndex: 1 }));

    const items = store.get(ID(1)).items;
    expect(items).toHaveLength(MAX_STORED_ITEMS);
    expect(store.findItem(ID(1), VISUAL(99))).toBeDefined();
    expect(store.findItem(ID(1), VISUAL(1))).toBeUndefined();
  });

  it("never evicts a step's own picture while an answer's is available", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item({ visualId: VISUAL(50), stepIndex: 3 }));
    for (let i = 0; i < MAX_STORED_ITEMS; i += 1) {
      store.saveItem(ID(1), item({ visualId: VISUAL(i + 1), origin: "talk", stepIndex: 1 }));
    }
    expect(store.findItem(ID(1), VISUAL(50))).toBeDefined();
  });
});

describe("findItem", () => {
  it("finds a stored picture by the id the client will send", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item({ visualId: VISUAL(7) }));
    expect(store.findItem(ID(1), VISUAL(7))?.visualId).toBe(VISUAL(7));
  });

  it("returns undefined for an id this lesson never held", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    expect(store.findItem(ID(1), VISUAL(7))).toBeUndefined();
  });

  it("returns undefined for a lesson that does not exist, rather than throwing", () => {
    expect(new LessonStore(10_000).findItem(ID(9), VISUAL(1))).toBeUndefined();
  });
});

/**
 * A mid-class language switch re-teaches every step from `fromStepIndex` on, so the pictures for
 * those steps illustrate words that are no longer being said.
 *
 * Keeping them is not merely untidy: `replacePlan` runs BEFORE the replacement pictures stream,
 * and a failure is not stored — so a replacement that never arrives would leave the English
 * picture to replay as ready inside a class that is now in Hindi.
 */
describe("replacePlan", () => {
  function switched(): LessonStore {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item({ visualId: VISUAL(1), stepIndex: 0 }));
    store.saveItem(ID(1), item({ visualId: VISUAL(2), stepIndex: 1 }));
    store.saveItem(ID(1), item({ visualId: VISUAL(3), origin: "talk", stepIndex: 1 }));
    store.replacePlan(ID(1), plan(ID(1)), "hi", 1);
    return store;
  }

  it("drops the pictures of the steps being re-taught", () => {
    expect(switched().findItem(ID(1), VISUAL(2))).toBeUndefined();
  });

  it("keeps the pictures of the steps already taught", () => {
    expect(switched().findItem(ID(1), VISUAL(1))).toBeDefined();
  });

  /** An answer is not a step: it was asked and answered, and it keeps its own picture. */
  it("leaves an answer's picture alone", () => {
    expect(switched().findItem(ID(1), VISUAL(3))).toBeDefined();
  });
});

describe("discard", () => {
  /** `open()` runs before the moderation verdict, so a blocked lesson must not linger. */
  it("removes a record that never got a plan", () => {
    const store = opened();
    store.saveItem(ID(1), item());
    store.discard(ID(1));
    store.save(plan(ID(1)), "primary", "en", "auto");
    expect(store.get(ID(1)).items).toHaveLength(0);
  });

  it("leaves a lesson that did get a plan alone", () => {
    const store = opened();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.discard(ID(1));
    expect(store.get(ID(1)).plan.lessonId).toBe(ID(1));
  });
});
