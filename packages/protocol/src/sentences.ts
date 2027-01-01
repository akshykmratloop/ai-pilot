import { LANGUAGES, type LangCode } from "./language";

/**
 * Split narration into sentences, so Aria can speak one at a time (task 1.10).
 *
 * Nothing in the voice layer could do this before. `chunkText` is not a sentence splitter: it
 * returns the whole string untouched under 180 characters and exists only for Chrome's ~15-second
 * truncation bug. Per-sentence utterances are what make an inter-sentence gap, a mid-step speed
 * change and a caption that follows the voice possible at all.
 *
 * **It lives in the protocol, not in the web voice layer, because two sides count sentences.**
 * The voice speaks them; `pacingCheck.ts` on the server measures a written step against the same
 * `PACING` table the voice paces itself from. A second splitter on the server would measure
 * something other than what the student hears, which is the precise drift the pacing table exists
 * to prevent.
 *
 * The boundary characters come from `LanguageCore.sentenceEnd` and are compared with `includes`
 * rather than compiled into a pattern — the same convention `findBreakPoint` states: a language
 * adds its punctuation as data, not as a regex someone has to escape correctly. Hindi's entry
 * carries the danda, so Devanagari breaks where it actually ends a statement.
 */

/**
 * A period straight after a single letter is an initial ("J. Bose"), not an end.
 *
 * Longer abbreviations — "Dr.", "Mrs." — DO split, and `sentences.test.ts` pins that rather than
 * pretending otherwise. The cost is one extra inter-sentence gap and a short caption line, not a
 * wrong lesson, and the alternative is a closed list of titles that rots. `SPOKEN_STYLE` asks the
 * model for plain conversational prose, so these are rare in narration to begin with.
 */
function isInitial(text: string, enderAt: number): boolean {
  if (text[enderAt] !== ".") return false;
  const letter = text[enderAt - 1];
  if (letter === undefined || !/[A-Za-z]/.test(letter)) return false;
  const before = text[enderAt - 2];
  return before === undefined || /\s/.test(before);
}

export function splitSentences(text: string, lang: LangCode): string[] {
  // The registry still hands this over as a string of characters, which is the convention
  // `findBreakPoint` states — a language adds its punctuation as data. The Set is only the lookup:
  // `includes` on a string is a scan per character, inside a scan over the text.
  const enders = new Set(LANGUAGES[lang].sentenceEnd);
  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === undefined || !enders.has(char)) continue;
    if (isInitial(text, i)) continue;

    // Take any run of enders with the sentence: "Really?!" and "Wait..." are one sentence each.
    let end = i + 1;
    while (end < text.length) {
      const next = text[end];
      if (next === undefined || !enders.has(next)) break;
      end += 1;
    }

    const sentence = text.slice(start, end).trim();
    if (sentence) sentences.push(sentence);
    start = end;
    i = end - 1;
  }

  // Narration that stops without terminal punctuation is still a sentence to be spoken.
  const tail = text.slice(start).trim();
  if (tail) sentences.push(tail);

  return sentences;
}
