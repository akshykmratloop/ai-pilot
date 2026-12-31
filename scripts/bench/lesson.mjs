/** One lesson over SSE, timed from the client's side. */

/**
 * Both event names are accepted on purpose. Task 1.3b retires `step_visual` in favour of
 * `board_item` during this same phase, and a bench that knew only the old name would
 * silently write null for the only number it exists to move.
 */
export const FIRST_PICTURE = new Set(["step_visual", "board_item"]);
export const PICTURE_FAILED = new Set(["step_visual_failed", "board_item_failed"]);

/** Splits whole SSE frames off a buffer, returning the remainder for the next chunk. */
export function parseSseFrames(buffer) {
  const frames = [];
  let rest = buffer;
  let split = rest.indexOf("\n\n");
  while (split !== -1) {
    const frame = rest.slice(0, split);
    rest = rest.slice(split + 2);
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("");
    if (data.length > 0) {
      try {
        frames.push(JSON.parse(data));
      } catch {
        /* A frame we cannot parse is reported by the caller as an unknown event. */
        frames.push({ type: "__unparseable__" });
      }
    }
    split = rest.indexOf("\n\n");
  }
  return { frames, rest };
}

/**
 * Client-side arrival times. The server's own record is the primary source; this is the
 * cross-check.
 *
 * `msToFirstStep` is the headline figure. `msToPlan` now means "the plan is COMPLETE": the
 * planner streams one step per line, so `plan` arrives after every step and after some
 * pictures. A baseline taken before that change has no `msToFirstStep` column, and its
 * `msToPlan` means something else — see `docs/benchmarks/README.md`.
 */
function emptyMarks() {
  return {
    msToPlanStarted: null,
    msToFirstStep: null,
    msToPlan: null,
    msToFirstPicture: null,
    msToDone: null,
    steps: 0,
    pictures: 0,
    picturesFailed: 0,
  };
}

export async function runLesson(baseUrl, topic, level, now = () => performance.now()) {
  const started = now();
  const since = () => Math.round(now() - started);
  const marks = emptyMarks();
  let lessonId = null;
  let outcome = "incomplete";
  let errorCode = null;

  const response = await fetch(`${baseUrl}/v1/lessons`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ topic, level }),
  });
  if (!response.ok || response.body === null) {
    return { lessonId, marks, outcome: "http_error", errorCode: String(response.status) };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { frames, rest } = parseSseFrames(buffer);
    buffer = rest;
    for (const event of frames) {
      if (event.type === "plan_started") {
        marks.msToPlanStarted = since();
        lessonId = event.lessonId ?? null;
      } else if (event.type === "plan_step") {
        marks.msToFirstStep ??= since();
        marks.steps += 1;
      } else if (event.type === "plan") {
        marks.msToPlan = since();
      } else if (FIRST_PICTURE.has(event.type)) {
        marks.msToFirstPicture ??= since();
        marks.pictures += 1;
      } else if (PICTURE_FAILED.has(event.type)) {
        marks.picturesFailed += 1;
      } else if (event.type === "done") {
        marks.msToDone = since();
        outcome = "done";
      } else if (event.type === "error") {
        outcome = "error";
        errorCode = event.code ?? null;
      }
    }
  }
  return { lessonId, marks, outcome, errorCode };
}
