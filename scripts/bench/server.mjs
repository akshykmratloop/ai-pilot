import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/**
 * Starts the API as a child process and keeps its stdout.
 *
 * The bench owns the server so it can read the one `lesson timing` line the recorder
 * writes per lesson. That line is the PRIMARY measurement; the client's SSE arrival times
 * are the cross-check, because they include network and SSE flush and exclude every
 * server-internal phase. Reading the stream is also how retries are counted, since the
 * record deliberately has no retries column.
 */

export const TIMING_LOG_MESSAGE = "lesson timing";
const RETRY_LOG_MESSAGE = "retrying model call";
const READY_TIMEOUT_MS = 30_000;
const API_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "apps", "api");

/** Asks the OS for a free port, so nothing here hardcodes one. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForHealth(baseUrl, child) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`API exited early with code ${child.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch {
      /* Not listening yet. */
    }
    await sleep(150);
  }
  throw new Error(`API did not become healthy within ${READY_TIMEOUT_MS} ms`);
}

/**
 * `tsx src/main.ts` rather than the package's `start` script: that one passes
 * `--env-file=.env`, and .env is gitignored, so a clean clone has none. main.ts reads
 * process.env only, so the whole configuration can be handed over directly.
 */
export async function startApi(target, env) {
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn("node", ["--import", "tsx", "src/main.ts"], {
    cwd: API_DIR,
    env: {
      ...env,
      PORT: String(port),
      HOST: "127.0.0.1",
      LLM_PROVIDER: target === "live" ? "anthropic" : "fake",
      LOG_LEVEL: "info",
      MODEL_METRICS: "log",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const timings = [];
  let retries = 0;
  let stdout = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
    let split = stdout.indexOf("\n");
    while (split !== -1) {
      const line = stdout.slice(0, split);
      stdout = stdout.slice(split + 1);
      if (line.includes(TIMING_LOG_MESSAGE) || line.includes(RETRY_LOG_MESSAGE)) {
        try {
          const parsed = JSON.parse(line);
          if (parsed.msg === TIMING_LOG_MESSAGE) timings.push(parsed);
          else if (parsed.msg === RETRY_LOG_MESSAGE) retries += 1;
        } catch {
          /* A non-JSON line is not a record; pino writes JSON. */
        }
      }
      split = stdout.indexOf("\n");
    }
  });
  const stderr = [];
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => stderr.push(chunk));

  try {
    await waitForHealth(baseUrl, child);
  } catch (error) {
    child.kill("SIGTERM");
    // The server's own stderr is the useful part; the cause keeps the stack that found it.
    throw new Error(`${error.message}\n${stderr.join("")}`, { cause: error });
  }

  return {
    baseUrl,
    timings,
    retries: () => retries,
    async stop() {
      if (child.exitCode !== null) return;
      child.kill("SIGTERM");
      // Give the record a moment to flush before the pipe closes.
      await sleep(250);
      if (child.exitCode === null) child.kill("SIGKILL");
    },
  };
}
