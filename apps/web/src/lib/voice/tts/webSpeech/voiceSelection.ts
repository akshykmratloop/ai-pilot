/**
 * Voice selection for the Web Speech API: loading the list, and ranking it for a language.
 */

import { LANGUAGES, type LangCode } from "@aipilot/protocol";

const VOICES_WAIT_TIMEOUT = 5000; // ms

export async function getVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  let voices = synth.getVoices();

  if (voices.length === 0) {
    await new Promise<void>((resolve) => {
      const handler = () => {
        voices = synth.getVoices();
        if (voices.length > 0) {
          synth.removeEventListener("voiceschanged", handler);
          resolve();
        }
      };
      synth.addEventListener("voiceschanged", handler);
      setTimeout(() => {
        synth.removeEventListener("voiceschanged", handler);
        resolve();
      }, VOICES_WAIT_TIMEOUT);
    });
  }

  return voices;
}

/**
 * Names that tend to mark a better voice within one locale. Not a language test.
 *
 * The previous version combined this pattern with `lang.startsWith("en-")` in a single `find`,
 * which made the name the gatekeeper: a Hindi lesson got no voice at all because Kalpana and
 * Swara match none of these words, and a bare-`en` voice could never be preferred however good
 * its name. Ranking by locale first and name second separates the two questions.
 */
const PREFERRED_NAME = /Google|Natural|Neural|Samantha|Aria|Swara|Kalpana|Madhur|Female/;

/** Exact locale, then same language, then nothing — with the reason for each rung stated. */
function score(voice: SpeechSynthesisVoice, lang: LangCode): number {
  const target = LANGUAGES[lang].speechLang.toLowerCase();
  const base = target.split("-")[0] ?? target;
  const actual = voice.lang.toLowerCase().replace("_", "-");
  const named = PREFERRED_NAME.test(voice.name) ? 1 : 0;

  // `hi-IN` for a Hindi lesson, `en-IN` for an English one: the accent the student expects.
  if (actual === target) return 100 + named;
  // Same language, other region — a US or UK English voice for an Indian English lesson. Still
  // correct speech, just not the accent `speechLang` asks for.
  if (actual === base || actual.startsWith(`${base}-`)) return 50 + named;
  return 0;
}

/**
 * The best available voice for a language, or `undefined` if the browser has none.
 *
 * `undefined` is an honest answer, not a failure to handle: Chrome on Windows ships no Hindi
 * voice at all in some installs, and the caller's job is then to show the no-voice banner and
 * keep teaching in text rather than to narrate Devanagari through an English voice, which is
 * unintelligible. It deliberately does NOT fall back to another language.
 */
export function selectVoice(
  voices: SpeechSynthesisVoice[],
  lang: LangCode,
): SpeechSynthesisVoice | undefined {
  let best: SpeechSynthesisVoice | undefined;
  let bestScore = 0;

  for (const voice of voices) {
    const value = score(voice, lang);
    // Strictly greater, so ties keep the browser's own order — which puts the default first.
    if (value > bestScore) {
      bestScore = value;
      best = voice;
    }
  }

  return best;
}
