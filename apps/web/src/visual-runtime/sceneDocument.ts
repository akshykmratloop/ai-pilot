import { LANGUAGES, langAttributes, type LangCode } from "@aipilot/protocol";
import { RUNTIME_AUDIT_SCRIPT } from "./runtimeAudit";
import { BASE_STYLE, buildFixedCsp } from "./sandboxDocument";
import { BOARD_VENDOR_PATH } from "./vendorPaths.mjs";

/**
 * The persistent board frame's `srcdoc`: one document per class, created empty.
 *
 * The difference from `sandboxDocument.ts` is the whole point of slice 3. That one bakes a
 * sanitized HTML fragment into `<body>`, so a new picture means a new document and the frame
 * reboots on every step. This one ships **no picture at all** — the body is empty and every scene
 * arrives later over the MessagePort as TEXT, which the engine inside parses and draws. So the
 * document is created once, the engine is parsed once, and a step change costs a message.
 *
 * It also removes the HTML path's largest attack surface rather than re-securing it: there is no
 * model-written markup here, so `sanitizeFragment` is not in this path. Every element is built by
 * the engine through `dom.ts`'s attribute whitelist.
 */

export interface SceneDocumentOptions {
  /**
   * Absolute origin the vendored board bundle is served from.
   *
   * Absolute because a `srcdoc` frame has an opaque origin and cannot resolve a relative path —
   * the same reason `threeUrl` is absolute on the HTML path.
   */
  origin: string;
  /**
   * The language the frame OPENS in.
   *
   * The child rewrites `documentElement.lang` before each render (requirement C3 via the bridge's
   * `render.lang`), so this is the value that holds before the first scene arrives. It is here at
   * all because a `lang`-less document is how Devanagari loses its font stack and its shaping
   * silently — `prepareVisual.ts` learned that on the HTML path.
   */
  lang?: LangCode;
}

/**
 * A string safe to embed in a `<script>` body.
 *
 * JSON-encoded because a script body is JavaScript, not markup — `escapeAttribute` would turn a
 * quote into literal `&quot;` text there — and then every `<` is re-encoded as a unicode escape,
 * which the JS parser reads back as `<` while the HTML parser can no longer find a closing script
 * tag in it. `CSP_SAFE_URL` already refuses an origin containing `<`, so this is the second gate.
 */
function scriptLiteral(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Returns the complete `srcdoc` for the persistent frame.
 *
 * Head order is load-bearing, as on the HTML path: the CSP meta must be the first child so it
 * governs everything after it, then charset and viewport, the base style, the engine bundle, the
 * audit reporter, and last the call that hands the engine its window.
 *
 * **`RUNTIME_AUDIT_SCRIPT` is included and `RUNTIME_SCRIPT` is not**, which is a decision and not an
 * omission. The audit script only DEFINES `window.__bbAudit`. The runtime script would, in this
 * frame, do two wrong things: `runtimeScript.ts:111-121` auto-runs the audit on a timer after load,
 * which in a frame whose body is empty at boot is a blank-board report fired before any scene
 * exists; and it owns `ready`/`pause`/`resume`, which here belong to the engine's own client, since
 * it is the thing that knows when a scene has actually been drawn.
 */
export function buildSceneDocument(options: SceneDocumentOptions): string {
  const { origin, lang = "en" } = options;
  const csp = escapeAttribute(buildFixedCsp(origin));
  const boardUrl = escapeAttribute(`${origin.replace(/\/+$/, "")}${BOARD_VENDOR_PATH}`);
  const attributes = langAttributes(LANGUAGES[lang]);

  return (
    `<!doctype html><html lang="${escapeAttribute(attributes.lang)}" dir="${attributes.dir}"><head>` +
    `<meta http-equiv="Content-Security-Policy" content="${csp}">` +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<style>${BASE_STYLE}</style>` +
    `<script src="${boardUrl}"></script>` +
    `<script>${RUNTIME_AUDIT_SCRIPT}</script>` +
    /* Called rather than auto-run: the engine bundle must LOAD with no DOM at all — both
       `bundle.test.ts` and `build-board.mjs` evaluate it in a VM with no `window` — so a
       top-level `addEventListener` inside the engine would fail the build, not this line.

       The origin is passed so the frame can check who handed it its port — the same value the CSP
       above is built from, so the document tells the frame who embedded it rather than leaving it
       to guess. See `scriptLiteral` for why it is encoded that way and not attribute-escaped. */
    `<script>window.AriaBoard&&window.AriaBoard.connect(window,${scriptLiteral(origin)});</script>` +
    "</head><body></body></html>"
  );
}
