import "@testing-library/jest-dom/vitest";
import { beforeEach } from "vitest";

/**
 * Two pieces of browser state that jsdom does NOT give each test fresh, and both cost a CI red.
 *
 * Found on commit `3148279`: three `ClassroomScreen` tests passed on this machine and failed on
 * the runner. Neither cause was in the product code.
 *
 * 1. **`sessionStorage` survives every test in a file.** Task 1.12 made the classroom write
 *    `aria.lesson` there as soon as the server names a lesson, so the FIRST test in a file leaves
 *    a remembered class behind and the SECOND one resumes it instead of starting one — which is
 *    the opposite of what a test named "requests a new lesson" is asserting. A fresh tab per test
 *    is what every one of these tests already assumes.
 * 2. **`fetch` was the real one.** Both `streamLessonEvents` and `fetchLessonSnapshot` take an
 *    injectable `fetchImpl` that defaults to the global, so a test that forgets to inject reaches
 *    `http://localhost:4000` for real. This machine had an API server listening there; the runner
 *    had none, so the resume came back 404 ("that class has ended", start a new one → green) here
 *    and as a transport failure ("something is wrong", show the error → red) there. A unit suite
 *    whose result depends on whether a dev server happens to be up is not a unit suite.
 *
 * The guard throws by name rather than returning an empty response, because a test that reaches
 * the network is a defect in the test, and the only useful outcome is a failure that says so.
 * Registered here, so it is in place before any file's own `beforeEach` replaces it with a mock.
 */
beforeEach(() => {
  if (typeof window === "undefined") return;
  window.sessionStorage.clear();
  window.localStorage.clear();
  globalThis.fetch = (input: RequestInfo | URL): never => {
    throw new Error(
      `A web test reached the network (${String(input)}). Pass fetchImpl, or mock the module.`,
    );
  };
});

/**
 * jsdom ships `<dialog>` as an element with no behaviour.
 *
 * Verified in jsdom 31.3.0: `HTMLDialogElementImpl` is literally
 * `class HTMLDialogElementImpl extends HTMLElementImpl {}` — an empty subclass — so `showModal`
 * and `close` are `undefined` and calling either throws `TypeError: not a function`. Without
 * this, any test that opens the style fan dies on the open, and `StyleFanSheet` would have to be
 * written as a hand-rolled overlay to be testable at all.
 *
 * What the polyfill provides is the `open` ATTRIBUTE contract and the `close` event, which is
 * what the component's own logic depends on. What it cannot provide — the top layer, the real
 * focus trap, `::backdrop`, inerting the rest of the document — is not simulated here, because a
 * fake that behaves correctly would let a test pass while the browser did something else. Those
 * belong to task 1.0b's Playwright run and are named there, not quietly faked here.
 */
function polyfillDialog(): void {
  const proto = globalThis.HTMLDialogElement?.prototype;
  if (!proto || typeof proto.showModal === "function") return;

  proto.showModal = function showModal(this: HTMLDialogElement): void {
    this.setAttribute("open", "");
  };
  proto.show = function show(this: HTMLDialogElement): void {
    this.setAttribute("open", "");
  };
  proto.close = function close(this: HTMLDialogElement, returnValue?: string): void {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    if (returnValue !== undefined) this.returnValue = returnValue;
    this.dispatchEvent(new Event("close"));
  };
}

polyfillDialog();
