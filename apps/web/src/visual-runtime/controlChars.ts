function isControlCode(code: number): boolean {
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
}

/** Replaces C0/C1 control characters (and optionally the space character) with `replacement`. */
export function replaceControlChars(
  value: string,
  replacement: string,
  options: { includeSpace?: boolean } = {},
): string {
  let output = "";
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    const isSpace = options.includeSpace === true && code === 0x20;
    output += isControlCode(code) || isSpace ? replacement : char;
  }
  return output;
}
