import type { ChatMessage } from "./types";

export function chatWith(
  chat: ChatMessage[],
  role: ChatMessage["role"],
  text: string,
): ChatMessage[] {
  return [...chat, { id: crypto.randomUUID(), role, text }];
}
