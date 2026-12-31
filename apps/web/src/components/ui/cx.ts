export type ClassValue = string | false | null | undefined;

/** Joins conditional class names; falsy values are dropped. */
export function cx(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}
