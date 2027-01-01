import { LANGUAGES, type LangCode } from "@aipilot/protocol";

/** Chrome truncates an utterance at roughly 15 seconds; 180 characters stays inside that. */
export const MAX_CHUNK_LENGTH = 180;

/** How far back the boundary search looks before giving up on a clean break. */
const LOOKBACK = 50;

/**
 * Split narration into utterance-sized pieces, breaking where the language ends a sentence.
 *
 * Lives here rather than in `provider.ts` because that file was already at 175 of its 200 lines
 * (the `helpers.ts` precedent), and because the boundary rule is a property of the language, not
 * of the synthesiser.
 *
 * The one real change from the previous version: the boundary characters come from
 * `LanguageCore.sentenceEnd` instead of a hardcoded `/[.!?]/`. Hindi ends statements with the
 * danda, so the old test could not see a sentence end at all and cut Devanagari at whatever the
 * space search found — which for a conjunct is a cut between a consonant and its vowel sign.
 *
 * The 50-character lookback is deliberately unchanged. A sentence longer than that still falls
 * through to the space search, exactly as `chunking.test.ts` pins it; widening the window is a
 * separate change with its own evidence, and mixing it into the Hindi fix would make both
 * unverifiable.
 */
export function chunkText(text: string, lang: LangCode): string[] {
  if (text.length <= MAX_CHUNK_LENGTH) return [text];

  const enders = LANGUAGES[lang].sentenceEnd;
  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= MAX_CHUNK_LENGTH) {
      if (remaining) chunks.push(remaining);
      break;
    }
    const breakPoint = findBreakPoint(remaining, MAX_CHUNK_LENGTH, enders);
    const chunk = remaining.slice(0, breakPoint).trim();
    remaining = remaining.slice(breakPoint).trim();
    if (chunk) chunks.push(chunk);
  }

  return chunks.length > 0 ? chunks : [text];
}

/**
 * Where to cut: the last sentence end within the lookback, else the last space, else the limit.
 *
 * `enders` is a string of characters rather than a regular expression so it can come straight
 * from the registry — a language adds its punctuation as data, not as a pattern someone has to
 * escape correctly.
 */
export function findBreakPoint(text: string, maxLen: number, enders: string): number {
  for (let i = maxLen; i >= maxLen - LOOKBACK && i > 0; i -= 1) {
    const char = text[i - 1];
    if (char && enders.includes(char)) return i;
  }
  for (let i = maxLen; i >= maxLen - LOOKBACK && i > 0; i -= 1) {
    const char = text[i];
    if (char && /\s/.test(char)) return i;
  }
  return maxLen;
}
