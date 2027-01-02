import { LANG_CODES, MAX_SCENE_TEXT_CHARS } from "@aipilot/protocol";
import { z } from "zod";
import { MAX_AUDIT_DETAIL_CHARS, MAX_AUDIT_VIOLATIONS } from "./audit";
import { replaceControlChars } from "./controlChars";

/** Upper bound on the error text the sandbox may report; longer payloads are dropped. */
export const MAX_ERROR_MESSAGE_CHARS = 300;

/**
 * Upper bound on ONE bridge message, in UTF-8 bytes, enforced in both directions.
 *
 * **Not §3.8's 16 KB, and the arithmetic is why.** That figure predates `MAX_SCENE_TEXT_CHARS`:
 * a scene is allowed 6 000 characters, Devanagari costs 3 UTF-8 bytes per code point, and
 * `JSON.stringify` does not escape non-ASCII — so the largest LEGITIMATE `render` message is about
 * 18 KB and a 16 KB byte cap would drop valid Hindi scenes while passing every English one. That is
 * C2 and C3 failing silently on the size check, which is the same mistake this repo already fixed
 * twice (grapheme bounds in `cleanText`, the Devanagari font floor). The cap exists to stop a
 * multi-megabyte denial, not to shave kilobytes, so it is set above the largest message the schemas
 * admit and the reason is written down rather than rediscovered.
 *
 * Measured on the JSON encoding, which is an approximation of what structured clone actually
 * transfers — it is the only portable measure, and what it approximates well is the thing the cap
 * is about.
 */
export const MAX_BRIDGE_MESSAGE_BYTES = 32 * 1024;

/**
 * The highest sentence cue index the engine can act on, copied from `CAPS.maxSentenceCue`.
 *
 * A literal rather than an import, for the same reason `fontFloorPx` travels on the message: the
 * engine barrel pulls the whole parser and renderer, and importing it here would put them in the
 * EAGER parent bundle, which §3.11's byte budget exists to prevent. `frame/constants.pin.test.ts`
 * asserts the two numbers are still equal, which is what makes a copy acceptable in this repo.
 */
export const MAX_SENTENCE_CUE = 39;

const encoder = new TextEncoder();

/**
 * Whether a message is inside the size cap.
 *
 * Returns false for anything `JSON.stringify` cannot handle (a cycle, a BigInt), because an
 * unmeasurable message is not a safe message — and `postMessage` would throw on it anyway, inside
 * whichever handler happened to be running.
 */
export function isWithinSizeCap(data: unknown): boolean {
  try {
    const json = JSON.stringify(data);
    if (typeof json !== "string") return false;
    return encoder.encode(json).length <= MAX_BRIDGE_MESSAGE_BYTES;
  } catch {
    return false;
  }
}

function cleanErrorText(value: string): string {
  return replaceControlChars(value, " ").replace(/\s+/g, " ").trim();
}

/**
 * One rendered text node as the frame measured it.
 *
 * Every field is bounded, because this crosses a trust boundary: the model wrote the label that
 * `text` echoes, and the numbers come from a document it controls. `.finite()` matters — a
 * `NaN` or `Infinity` scale would silently pass every comparison the audit makes.
 */
const TextMeasurementSchema = z.object({
  text: z.string().max(MAX_AUDIT_DETAIL_CHARS).transform(cleanErrorText),
  fontSizeUnits: z.number().finite().min(0).max(10_000),
  widthPx: z.number().finite().min(0).max(100_000),
  tofuWidthPx: z.number().finite().min(0).max(100_000).nullable(),
});

/**
 * What the frame measured about the picture it drew (§3.7).
 *
 * Measurements, not verdicts. The frame can only see `getCTM()`, `getBBox()` and `measureText()`;
 * the level, the language and the labels the plan asked for are the PARENT's knowledge, so the
 * rules are evaluated there, once, in `audit.ts`. The alternative — the frame deciding — needs a
 * second copy of every threshold inside an untestable script string, which is how two copies of
 * a rule drift apart.
 */
const AuditReportSchema = z.object({
  scale: z.number().finite().min(0).max(1_000),
  renderedNodes: z.number().int().min(0).max(100_000),
  langAttribute: z.string().max(MAX_AUDIT_DETAIL_CHARS).nullable(),
  texts: z.array(TextMeasurementSchema).max(MAX_AUDIT_VIOLATIONS),
  /**
   * Which picture this measures — present on the scene path, absent on the HTML path.
   *
   * Optional rather than required because the HTML frame never needed it: one frame drew one
   * picture, so the only report it could send was about that picture. A PERSISTENT frame posts a
   * report after each `rendered`, and one arriving after a step change would otherwise be judged
   * against the next picture's language and level — R13 in particular reading the wrong one.
   */
  visualId: z.uuid().optional(),
});
export type AuditReport = z.infer<typeof AuditReportSchema>;

const LangCodeSchema = z.enum(LANG_CODES);

/**
 * Messages the sandboxed document may send to the parent over the MessagePort.
 *
 * `render_error` is per-`visualId` and says nothing about the frame: one scene failing is one slot
 * failing, and `bridge.ts`'s frame-level `error` — which latches — stays the deliberate exception
 * for "the frame never booted".
 */
export const ChildMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({
    type: z.literal("error"),
    message: z.string().max(MAX_ERROR_MESSAGE_CHARS).transform(cleanErrorText),
  }),
  z.object({ type: z.literal("audit"), report: AuditReportSchema }),
  z.object({
    type: z.literal("rendered"),
    visualId: z.uuid(),
    /** How long the render took, for the V3 mark the parent writes on receipt. */
    ms: z.number().finite().min(0).max(600_000),
  }),
  z.object({
    type: z.literal("render_error"),
    visualId: z.uuid(),
    /** The 1-based scene line that failed, or 0 when the failure is not attributable to one. */
    line: z.number().int().min(0).max(10_000),
    code: z.string().max(MAX_ERROR_MESSAGE_CHARS).transform(cleanErrorText),
  }),
]);
export type ChildMessage = z.infer<typeof ChildMessageSchema>;

/**
 * Messages the parent sends into the sandbox.
 *
 * `render` carries scene TEXT, not a parsed document: the parser lives in the frame's own bundle
 * (§3.11's gzip budget is why), so shipping a parsed graph would mean parsing in the parent too.
 * `fontFloorPx` travels with it because the floor is the parent's knowledge — the level and the
 * language are — and the engine must not hold a second copy of `fontFloorPx`.
 */
export const ParentMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("pause") }),
  z.object({ type: z.literal("resume") }),
  z.object({
    type: z.literal("render"),
    visualId: z.uuid(),
    scene: z.string().min(1).max(MAX_SCENE_TEXT_CHARS),
    preset: z.string().min(1).max(64),
    lang: LangCodeSchema,
    /**
     * The `lang` and `dir` the frame's document root should carry for this scene.
     *
     * Sent rather than derived in the frame, for the same reason as `fontFloorPx`: the registry is
     * the parent's knowledge, and the engine bundle cannot import `@aipilot/protocol` (§3.11's
     * gzip budget, held by `importHygiene.test.ts`). Deriving it from `lang` in the child would
     * mean a second copy of the registry — and the first version of this slice planned exactly
     * that, which would have written `lang="hi"` over the `lang="hi-IN"` the document opens with.
     * `htmlLang` is regional on purpose (`language.ts:26-31`).
     */
    htmlLang: z.string().min(2).max(35),
    dir: z.enum(["ltr", "rtl"]),
    fontFloorPx: z.number().finite().min(1).max(200),
    /**
     * The valid preset and language ids, for the same reason and at a measured cost.
     *
     * The parser needs them to judge a scene's own `S <preset> <lang>` header and any later
     * `S <preset>` restyle line — which are written by a model, not by us — and the engine cannot
     * import the catalog to find them out (`importHygiene.test.ts`). So they travel here.
     *
     * **Per message rather than once per document, deliberately.** 35 ids and 2 codes is ≈ 700
     * bytes against `MAX_BRIDGE_MESSAGE_BYTES` of 32 KB, so a scene carrying its own catalog is
     * cheap; a `catalog` message sent once at handshake would be cheaper still, but it adds an
     * ordering dependency (it must land before the first `render`, which the bridge does not
     * currently guarantee) and §3.8's bridge table defines no such message. Revisit when the
     * catalog grows, not before.
     *
     * Bounded at 64 to match `validate.ts`'s `MAX_CATALOG_ENTRIES`, so neither side can accept a
     * list the other drops — which is exactly the disagreement `renderCommand.contract.test.ts`
     * now exists to catch.
     */
    presets: z.array(z.string().min(1).max(64)).min(1).max(64),
    langs: z.array(z.string().min(1).max(64)).min(1).max(64),
  }),
  z.object({ type: z.literal("reduced_motion"), on: z.boolean() }),
  z.object({
    type: z.literal("cue"),
    /**
     * "Every sentence cue up to here has now fired" — 0-based, never negative.
     *
     * `MAX_SENTENCE_CUE` rather than an open bound, and the same figure the frame enforces: the
     * engine clamps `@s<N>` at `CAPS.maxSentenceCue`, so a larger number here would be accepted by
     * the parent and dropped by the child — the silent disagreement
     * `renderCommand.contract.test.ts` exists for, which is why that file now covers a cue too.
     */
    index: z.number().int().min(0).max(MAX_SENTENCE_CUE),
  }),
]);
export type ParentMessage = z.infer<typeof ParentMessageSchema>;

/** Returns the validated message or `null`; anything unknown, malformed or oversized is dropped. */
export function parseChildMessage(data: unknown): ChildMessage | null {
  if (typeof data !== "object" || data === null) return null;
  if (!isWithinSizeCap(data)) return null;
  const result = ChildMessageSchema.safeParse(data);
  return result.success ? result.data : null;
}
