/**
 * Clean markdown, URLs, symbols, and HTML from text for speech synthesis.
 * Ported from voice-agent-ref/services/voice-worker/src/.../speech_clean.py
 */

/**
 * Strip markdown (headers, bold/italic, lists, code, links → labels),
 * URLs, HTML tags, emoji, stray symbols.
 * Keeps sentence punctuation. Collapses whitespace.
 */
export function cleanForSpeech(text: string): string {
  // Remove code fence markers (``` markers) but keep content
  let result = text.replace(/```/g, "");

  // Remove markdown bold/italic/code
  result = result.replace(/\*\*|__/g, "").replace(/`/g, "");

  // Convert markdown links [text](url) → text
  result = result.replace(/\[([^[\]\n]*)\]\(([^()\s]*)\)/g, "$1");

  // Remove bare URLs
  result = result.replace(/https?:\/\/\S+/g, "");

  // Remove HTML tags
  result = result.replace(/<[^>]+>/g, "");

  // Remove line markers (headers, lists) only at line start
  result = result
    .split("\n")
    .map((line) => {
      const stripped = line.trim();
      if (!stripped) return "";
      // Match # ## ### - * 1. 2. etc at line start (with optional leading space)
      const match = stripped.match(/^(#{1,6}|-|\*|\d{1,3}\.)\s+/);
      return match ? stripped.slice(match[0].length) : stripped;
    })
    .join(" ");

  // Remove emoji (most common Unicode emoji ranges)
  result = result.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "");

  // Collapse multiple spaces/tabs/newlines to single space
  result = result.replace(/\s+/g, " ");

  // Trim leading/trailing whitespace
  result = result.trim();

  return result;
}
