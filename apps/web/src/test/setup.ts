import "@testing-library/jest-dom/vitest";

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
