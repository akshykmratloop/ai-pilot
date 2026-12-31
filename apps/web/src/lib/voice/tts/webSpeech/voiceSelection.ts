/**
 * Voice selection utilities for Web Speech API.
 * Handles voice loading and preference selection.
 */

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

export function selectVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const preferred = voices.find(
    (v) => v.lang.startsWith("en-") && /Google|Natural|Samantha|Aria|Female/.test(v.name),
  );
  if (preferred) return preferred;
  return voices.find((v) => v.lang.startsWith("en"));
}
