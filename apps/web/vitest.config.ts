import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    globals: false,
    /**
     * `e2e/` is Playwright's, not vitest's.
     *
     * Vitest's default `include` collects every `.test.*` AND `.spec.*` file under the project, so
     * without this the Playwright specs are picked up by `pnpm -r test` and die on their
     * `@playwright/test` import. The exclusion is here rather than by naming the specs something
     * vitest ignores, because `.spec.ts` is what every Playwright convention and editor integration
     * expects.
     */
    exclude: [...configDefaults.exclude, "e2e/**"],
    /**
     * DO NOT set `pool: "vmThreads"` here. Measured 2027-01-01, and it does not work.
     *
     * The symptom that invites it is real: with the default pool this suite builds a fresh jsdom
     * per file across 46 files, which is over half of all tracked time and starves test bodies that
     * finish in well under a second in isolation. Vitest prints the `vmThreads` suggestion itself,
     * and it is dramatic — 26 s to 7 s.
     *
     * But the VM context does not provide Node's web globals, so `ReadableStream` is undefined and
     * 11 SSE tests fail at construction (`lib/sse/stream.liveness.test.ts` and friends build real
     * `Response(new ReadableStream(...))` objects). `isolate: false` was not tried for a different
     * reason: it shares the module registry across files, and this suite leans heavily on
     * `vi.mock`, so mock bleed between files is the likely result.
     *
     * What DID work is neither of those. `jsdom` stays the default, and the 25 test files that
     * need no DOM at all declare `// @vitest-environment node` on their first line. Measured over
     * the whole suite: jsdom time 118.0 s -> 82.3 s, environment share 58% -> 48%. The starved
     * repair case in `ClassroomScreen.test.tsx` went from failing about 1 run in 5 to passing
     * three consecutive full runs, and takes 2.9 s when its own file runs alone.
     *
     * So the remedy for a starved test here is to ask whether its file needs a DOM, NOT to raise
     * a deadline. The rule for a new file: no `document`, no `window`, no React render and no
     * `MessagePort` means the node environment. Two files look DOM-free and are not —
     * `tokens.drift.test.ts` parses the built sandbox document, and webSpeech
     * `chunking.test.ts` needs the speech globals — so the test run, never a grep, is what
     * decides which ones qualify.
     */
  },
});
