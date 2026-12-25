import { between, draw, type Drawing } from './drawing.ts';

const DURATION = 240;

/**
 * `<safer-drawing drawing="{...}">` draws at its own width, and moves from one drawing to the next
 * unless the viewer prefers no motion. Another `data-key` makes a new element, which starts still.
 */
export class DrawingElement extends HTMLElement {
  static readonly observedAttributes = ['drawing'];

  #shown: Drawing | undefined;
  #target: Drawing | undefined;
  #frame = 0;
  #width = 0;
  readonly #resizes = new ResizeObserver(([entry]) => {
    // In the next frame, because a new width can change the height, which is observed too.
    requestAnimationFrame(() => {
      this.#fit(entry?.contentRect.width ?? 0);
    });
  });

  connectedCallback(): void {
    this.#fit(this.clientWidth);
    this.#resizes.observe(this);
  }

  disconnectedCallback(): void {
    this.#resizes.disconnect();
    cancelAnimationFrame(this.#frame);
  }

  attributeChangedCallback(_name: string, _old: string | null, text: string | null): void {
    if (text === null) return;
    // Written by `drawingTag`, in the same bundle.
    const target = JSON.parse(text) as Drawing;
    const from = this.#shown;
    this.#target = target;
    cancelAnimationFrame(this.#frame);
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.#shown = target;
      this.#render();
      return;
    }
    const start = performance.now();
    const step = (time: number) => {
      const progress = Math.min(1, Math.max(0, (time - start) / DURATION));
      this.#shown = progress === 1 ? this.#target : between(from, target, progress);
      this.#render();
      if (progress < 1) this.#frame = requestAnimationFrame(step);
    };
    this.#frame = requestAnimationFrame(step);
  }

  #fit(size: number): void {
    const width = Math.round(size);
    if (width === 0 || width === this.#width) return;
    this.#width = width;
    this.#render();
  }

  #render(): void {
    if (this.#shown && this.#width > 0) this.innerHTML = draw(this.#shown, this.#width).text;
  }
}
