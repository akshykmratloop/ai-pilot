import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    globals: false,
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
     * The contention is therefore accepted, and the one test it starves carries a deadline with
     * headroom plus an explanation. See `ClassroomScreen.test.tsx`'s repair case.
     */
  },
});
