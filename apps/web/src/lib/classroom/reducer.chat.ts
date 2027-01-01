import type { ExchangeTurn } from "@aipilot/protocol";
import type { ChatMessage } from "./types";

export function chatWith(
  chat: ChatMessage[],
  role: ChatMessage["role"],
  text: string,
): ChatMessage[] {
  return [...chat, { id: crypto.randomUUID(), role, text }];
}

/**
 * The transcript of a class being resumed, in the order it was spoken (K8, task 1.12).
 *
 * It REPLACES the notebook rather than appending to it: a resume runs on a freshly reset state,
 * and appending would double every line if the hook ever ran twice — which StrictMode makes a
 * real possibility rather than a hypothetical one.
 *
 * Only the last four exchanges exist to restore, because that is all `recordExchange` keeps. The
 * notebook therefore starts part-way through a long conversation, which is honest: the server has
 * forgotten the rest too, so showing more would promise the teacher remembers something she does
 * not.
 */
export function chatFromHistory(history: readonly ExchangeTurn[]): ChatMessage[] {
  return history.flatMap((turn) => [
    { id: crypto.randomUUID(), role: "student" as const, text: turn.question },
    { id: crypto.randomUUID(), role: "teacher" as const, text: turn.answer },
  ]);
}
