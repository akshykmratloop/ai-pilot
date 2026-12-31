import { vi } from "vitest";

export type MockFetch = ReturnType<typeof vi.fn>;

export function createMockFetch(): MockFetch {
  return vi.fn();
}
