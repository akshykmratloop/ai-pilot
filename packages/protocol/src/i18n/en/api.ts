import type { ApiStrings } from "../types";

export const EN_API: ApiStrings = {
  kidSafe: {
    invalid_request: "That request was not valid.",
    rate_limited: "Too many requests right now. Please wait a moment and try again.",
    topic_not_allowed: "Let's pick a different topic that is great for class.",
    lesson_not_found: "That class has ended. Please start a new one.",
    provider_unavailable: "The teacher is not available right now. Please try again soon.",
    upstream_error: "The teacher had trouble thinking that through. Please try again.",
    internal_error: "Something went wrong on our side. Please try again.",
  },
  teacherUnavailable: "The teacher is not available right now.",
  declineNarration:
    "That is not something we can talk about in class. Let's get back to our lesson, and ask me anything about it!",
  declineCaption: "Back to our lesson",
  answerTitle: "Answer",
  answerCaption: "Answer visual",
  answerBrief: "An illustration of the answer",
  visualFailed: "Could not draw this picture",
  repairFailed: "Could not redraw this picture",
  visualGone: "That picture is no longer on the board.",
  stepVisualFailed: "Could not draw this step",
};
