import { pino, type Logger } from "pino";
import type { AppConfig } from "./config";

export function createLogger(level: AppConfig["LOG_LEVEL"]): Logger {
  return pino({ level, redact: ["req.headers.authorization", "req.headers.cookie"] });
}
