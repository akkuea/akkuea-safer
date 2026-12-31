import { parse } from '../shared/json.ts';
import type { Fall } from './fall.ts';
import { amount, percent, price } from './format.ts';
import { html } from './html.ts';
import { en, type Messages } from './messages.en.ts';
import { es } from './messages.es.ts';
import { sound } from './sound.ts';
import type { Stage } from './state.ts';
import { paint, type Paints } from './tower-paint.ts';
import { LAYER, Tower } from './tower.ts';

const FRAME = 1000 / 60;
/** What the keys of the handle do, as a share of the price. */
const KEYS: Readonly<Record<string, number>> = {
  ArrowDown: -0.005,
  ArrowLeft: -0.005,
  ArrowUp: 0.005,
  ArrowRight: 0.005,
  PageDown: -LAYER,
  PageUp: LAYER,
  Home: -1,
  End: 1,
};

/**
 * `<safer-tower fall="..." language="es">` draws a loan as a tower that somebody can bring down. It
 * tells the page what the page has to say with a `stage` event, and the page presses its buttons with
 * {@link TowerElement.press}. With reduced motion it only shows where things end.
 *
 * With a `live` attribute it follows a loan on the network and nobody can move its price: `net` puts the
 * net up, `caught` drops the word into it, and the next `fall` is the loan that the net paid.
 */
export class TowerElement extends HTMLElement {
  static readonly observedAttributes = ['fall', 'live', 'language', 'theme'];

  readonly #isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly #tower = new Tower(sound, this.#isStill, () => {
    this.#tell();
  });
  /** The loan as the page gave it, for whoever builds the tower again. */
  #first: Fall | null = null;
  #m: Messages = en;
  #paints: Paints | undefined;
  #canvas = document.createElement('canvas');
  #frame = 0;
  #last = 0;
  #owed = 0;
  /** Where on the handle somebody holds it, or `null`. */
  #grip: number | null = null;
  #hasNews = false;
  #size = '';
  #top = '';
  readonly #resizes = new ResizeObserver(() => {
    this.#fit();
  });
  /** Nothing moves while nobody can see it. */
  readonly #sight = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(this.#frame);
    if (!entry?.isIntersecting || this.#isStill) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#run);
  });

  connectedCallback(): void {
    if (!this.firstChild) {
      this.innerHTML = html`<div class="marks">
        <p class="today number"></p>
        <div
          class="handle"
          role="slider"
          tabindex="0"
          aria-orientation="vertical"
          aria-valuemin="0"
        >
          <b></b><span></span>
        </div>
        <div class="sea">
          <p class="paid" role="status"></p>
          <p><span class="starts"></span> <b class="line"></b></p>
        </div>
      </div>`.text;
      this.#canvas.setAttribute('aria-hidden', 'true');
      this.prepend(this.#canvas);
      this.#listen();
    }
    this.#fit();
    this.#resizes.observe(this);
    this.#sight.observe(this);
    void document.fonts.ready.then(() => {
      this.#say();
    });
  }

  disconnectedCallback(): void {
    this.#resizes.disconnect();
    this.#sight.disconnect();
    cancelAnimationFrame(this.#frame);
  }

  attributeChangedCallback(name: string, old: string | null, text: string | null): void {
    if (old === text) return;
    if (name === 'fall') {
      // Written by the page, in the same bundle.
      const fall = text ? (parse(text) as Fall) : null;
      const isPaid = this.#first && fall && this.getAttribute('live') === 'caught';
      this.#first = fall;
      this.#paints = undefined;
      this.#fit();
      if (isPaid) this.#tower.land(fall);
      else this.#tower.show(fall);
    }
    if (name === 'live') {
      if (text === 'net' && this.#tower.net === 'off') this.#tower.toggleNet();
      if (text === 'caught') this.#tower.hold();
    }
    if (name === 'language') {
      this.#m = text === 'es' ? es : en;
      this.#fit();
    }
    if (name === 'theme') this.#paints = undefined;
    this.#show();
  }

  /** What the buttons of the page do. */
  press(what: string): void {
    const tower = this.#tower;
    if (what === 'crash') tower.crash();
    if (what === 'net') tower.toggleNet();
    if (what === 'sound') {
      sound.toggle();
      this.#tell();
    }
    if ((what === 'again' || what === 'again-net') && this.#first) {
      tower.again(this.#first, what === 'again-net');
      // It was hidden, and what is hidden takes no focus.
      this.#show();
      this.#find('.handle').focus({ preventScroll: true });
    }
    this.#show();
  }

  #find(selector: string): HTMLElement {
    const found = this.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`the tower has no ${selector}`);
    return found;
  }

  get #isLive(): boolean {
    return this.hasAttribute('live');
  }

  get #word(): string {
    const { word } = this.#m.tower;
    return word(this.#first?.way.direction !== 'rises');
  }

  /** Measures the space, and lays everything out again when that changed. */
  #fit(): void {
    const { clientWidth: width, clientHeight: height } = this;
    const size = `${width} ${height} ${this.#word}`;
    if (width === 0 || !this.firstChild || size === this.#size) return;
    this.#size = size;
    const scale = Math.min(2, devicePixelRatio || 1);
    this.#canvas.width = width * scale;
    this.#canvas.height = height * scale;
    this.#canvas.getContext('2d')?.setTransform(scale, 0, 0, scale, 0, 0);
    const narrow = innerWidth < 900;
    const flood = () => {
      const words = this.closest('.stage')?.querySelector('.words');
      if (narrow || !words) return height * 0.4;
      const above = words.getBoundingClientRect().top - this.getBoundingClientRect().top;
      return Math.min(height * 0.33, above - 22);
    };
    this.#tower.layout({ width, height, narrow, word: this.#word, flood });
    this.#show();
  }

  readonly #run = (now: number): void => {
    this.#owed = Math.min(50, this.#owed + now - this.#last);
    this.#last = now;
    const { room, isBusy } = this.#tower;
    let hasMoved = false;
    while (this.#owed >= FRAME) {
      this.#tower.step();
      this.#owed -= FRAME;
      hasMoved = true;
    }
    if (hasMoved) {
      if (isBusy || room !== this.#tower.room) this.#say();
      this.#watchSea();
      this.#paint();
    }
    this.#frame = requestAnimationFrame(this.#run);
  };

  #isDeep = false;
  /** The words turn dark once the sea is behind them. */
  #watchSea(): void {
    const { isOver, level, space } = this.#tower;
    const isDeep = isOver && level < space.height * (space.narrow ? 0.6 : 0.46);
    if (isDeep === this.#isDeep) return;
    this.#isDeep = isDeep;
    this.#tell();
  }

  /** In a moment, because the page may be in the middle of changing this element. */
  #tell(): void {
    if (this.#hasNews) return;
    this.#hasNews = true;
    queueMicrotask(() => {
      this.#hasNews = false;
      this.#show();
      const { net, isOver, line } = this.#tower;
      const stage: Stage = {
        net,
        sound: sound.isOn,
        sea: this.#isDeep && isOver ? 'high' : isOver ? 'rising' : 'low',
        at: price(line, 'up'),
      };
      if (this.isConnected)
        this.dispatchEvent(new CustomEvent('stage', { detail: stage, bubbles: true }));
    });
  }

  #show(): void {
    if (!this.firstChild || this.#tower.space.width === 0) return;
    this.#watchSea();
    this.#say();
    this.#paint();
  }

  #paint(): void {
    const g = this.#canvas.getContext('2d');
    if (g) paint(g, this.#tower, (this.#paints ??= this.#readPaints()), this.#isStill);
  }

  #readPaints(): Paints {
    const style = getComputedStyle(document.documentElement);
    const of = (name: string) => style.getPropertyValue(`--${name}`).trim();
    const isDark = document.documentElement.dataset['theme'] !== 'light';
    const isOld = this.#first?.old === true;
    return {
      ink: of('ink'),
      top: of('block-top'),
      side: of('block-side'),
      ghost: of('ghost'),
      line: of('edge'),
      signal: of('signal'),
      front: (tone) => {
        const [from, by] = isDark
          ? isOld
            ? [110, -26]
            : [250, -48]
          : isOld
            ? [150, 30]
            : [12, 34];
        const light = Math.round(from + by * tone);
        return `rgb(${light},${light},${light})`;
      },
    };
  }

  /** Every number that follows the price. */
  #say(): void {
    if (!this.firstChild) return;
    const tower = this.#tower;
    const { fall, paid, rail, ground, space } = tower;
    const t = this.#m.tower;
    const handle = this.#find('.handle');
    const isHeld = this.#isLive && tower.rescuing?.paid === false;
    // Not on this element, whose attributes belong to the page.
    this.#find('.marks').classList.toggle('away', !fall || tower.isOver || isHeld);
    const top = `${tower.wordTop - tower.deep[1] - (space.narrow ? 8 : 12)}px`;
    if (top !== this.#top) {
      // For the title of the page, which stands on the word. All of the page is styled again.
      this.#top = top;
      document.documentElement.style.setProperty('--word-top', top);
    }
    if (!fall) return;

    const falls = fall.way.direction === 'falls';
    const now = price(tower.price, falls ? 'up' : 'down');
    const left = percent(tower.roomLeft);
    const height = tower.rescuing?.paid ? tower.height : tower.heightOf(tower.room);
    this.#write('.handle b', now);
    this.#write('.handle span', t.left(left));
    handle.style.transform = `translate(${rail + 4}px, ${ground - Math.max(0, height)}px)`;
    const name = fall.names[fall.way.asset] ?? fall.way.asset;
    if (this.#isLive) {
      handle.setAttribute('role', 'img');
      handle.removeAttribute('tabindex');
      handle.setAttribute('aria-label', `${t.priceOf(name)}: ${t.value(now, left)}`);
    } else {
      handle.setAttribute('aria-label', t.priceOf(name));
      handle.setAttribute('aria-valuemax', (tower.full * 100).toFixed(1));
      handle.setAttribute('aria-valuenow', (tower.room * 100).toFixed(1));
      handle.setAttribute('aria-valuetext', t.value(now, left));
    }

    const today = this.#find('.today');
    this.#write('.today', `${paid ? t.now : t.today} ${price(fall.usd, falls ? 'up' : 'down')}`);
    today.style.transform = `translate(${rail + 12}px, ${ground - tower.heightOf(tower.full) - (space.narrow ? 54 : 58)}px)`;
    this.#write('.starts', paid ? t.startsNow : t.starts);
    this.#write('.line', price(tower.line, falls ? 'up' : 'down'));
    this.#write(
      '.paid',
      paid
        ? t.paid(
            `${amount(paid.amount, paid.decimals, 'up')} ${fall.names[paid.asset] ?? paid.asset}`,
          )
        : '',
    );
  }

  #write(selector: string, text: string): void {
    const element = this.#find(selector);
    if (element.textContent !== text) element.textContent = text;
  }

  #listen(): void {
    const tower = this.#tower;
    const handle = this.#find('.handle');
    handle.addEventListener('pointerdown', (event) => {
      if (tower.isBusy || !tower.fall || this.#isLive) return;
      this.#grip = event.clientY - (tower.ground - tower.heightOf(tower.room));
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (this.#grip === null) return;
      tower.drag(((tower.ground - (event.clientY - this.#grip)) / tower.layer) * LAYER);
      this.#show();
    });
    handle.addEventListener('keydown', (event) => {
      const by = KEYS[event.key];
      if (by === undefined || this.#isLive) return;
      event.preventDefault();
      tower.drag(tower.room + by);
      this.#show();
    });
    for (const name of ['pointerup', 'pointercancel'] as const) {
      handle.addEventListener(name, () => (this.#grip = null));
      this.#canvas.addEventListener(name, () => (tower.held = null));
    }
    if (this.#isStill) return;

    // Letters can be picked up and thrown, and the water moves under a finger.
    const at = (event: PointerEvent) => {
      const { left, top } = this.#canvas.getBoundingClientRect();
      return { x: event.clientX - left, y: event.clientY - top };
    };
    let last = 0;
    this.#canvas.addEventListener('pointerdown', (event) => {
      const { x, y } = at(event);
      const letter = tower.letterAt(x, y);
      if (!letter) return;
      tower.held = { letter, x, y };
      this.#canvas.setPointerCapture(event.pointerId);
    });
    this.#canvas.addEventListener('pointermove', (event) => {
      const { x, y } = at(event);
      if (tower.held) tower.held = { ...tower.held, x, y };
      this.#canvas.style.cursor = tower.held ? 'grabbing' : tower.letterAt(x, y) ? 'grab' : '';
      if (Math.abs(y - tower.level) < 40 && Math.abs(x - last) > 6)
        tower.poke(x, Math.min(4, Math.max(-4, event.movementY || 1.5)), 2);
      last = x;
    });
  }
}
