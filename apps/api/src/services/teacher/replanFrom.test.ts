import { describe, expect, it } from "vitest";
import { stepsToWrite } from "./replanFrom";

/**
 * The arithmetic the route test cannot reach at its edges.
 *
 * It matters because it is spent money either way: ask for too many steps and the assembled plan
 * fails `LessonPlanSchema` AFTER the model has been paid; ask for too few and a switch at the
 * last step produces a one-step tail that cannot satisfy the two-step floor.
 */

describe("stepsToWrite", () => {
  it("keeps the class the length the student can already see on the rail", () => {
    // A 5-step class, switching at step 2: steps 2, 3 and 4 are still to come.
    expect(stepsToWrite(5, 2)).toBe(3);
    expect(stepsToWrite(3, 1)).toBe(2);
  });

  it("never asks for more than the eight-step plan can hold", () => {
    // Seven taught steps leave room for exactly one more, whatever the old length was.
    expect(stepsToWrite(8, 7)).toBe(1);
    expect(stepsToWrite(8, 6)).toBe(2);
  });

  it("asks for at least one step even at the end of the class", () => {
    // Switching on the final step still has to teach something in the new language.
    expect(stepsToWrite(3, 2)).toBe(1);
  });

  it("asks for the two-step floor when nothing has been taught yet", () => {
    // A switch at step 0 replaces the whole class, and a plan of one step does not validate.
    expect(stepsToWrite(1, 0)).toBe(2);
    expect(stepsToWrite(2, 0)).toBe(2);
    expect(stepsToWrite(5, 0)).toBe(5);
  });
});
