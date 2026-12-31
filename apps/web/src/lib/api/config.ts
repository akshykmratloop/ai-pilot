import { z } from "zod";

/** Used only when NEXT_PUBLIC_API_URL is unset (local development). */
export const DEFAULT_API_URL = "http://localhost:4000";

const ApiUrlSchema = z.url();

/** Validates and normalizes a base URL: absolute http(s), no trailing slash. */
export function resolveApiUrl(raw: string | undefined): string {
  const value = (raw ?? "").trim() || DEFAULT_API_URL;
  const parsed = ApiUrlSchema.safeParse(value);
  if (!parsed.success || !/^https?:\/\//i.test(value)) {
    throw new Error(`Invalid NEXT_PUBLIC_API_URL: ${value}`);
  }
  return value.replace(/\/+$/, "");
}

// Next.js inlines NEXT_PUBLIC_* only for this literal `process.env.NEXT_PUBLIC_API_URL` reference.
export const API_URL = resolveApiUrl(process.env.NEXT_PUBLIC_API_URL);

/** Builds a full API URL from a path. */
export function apiUrl(path: string): string {
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
