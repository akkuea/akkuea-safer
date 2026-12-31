import { WAD } from '@akkuea/safer-core';
import { priceAfter, rescue, type Fall, type Rescue } from './fall.ts';
import { letterOf, SPACE, widthOf } from './letters.ts';
import { box, World, type Box } from './physics.ts';

/** One layer of the tower is always 5% of today's price. */
export const LAYER = 0.05;
/** How much of the price is left when a net catches the word. */
const LIMIT = LAYER;
/** Pixels between two points of the surface of the sea. */
export const RIPPLE = 9;
const GRAVITY = 0.583;
/** Frames that the net holds the word before it throws it, unless it waits for a real payment. */
const HOLD = 62;

/** Frames that a letter may take to find its place by itself. */
const PATIENCE = 40;

const TOWER = 1;
const WORD = 2;
const RUBBLE = 4;
const FRONT = 8;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const between = (low: number, high: number) => low + Math.random() * (high - low);
/** Heights are shares of a price, and only pixels depend on them, so a `number` will do. */
const share = (wad: bigint) => Number(wad) / Number(WAD);
const wad = (part: number) => BigInt(Math.round(part * 1e9)) * 10n ** 9n;

/** The same numbers on every visit, so that a tower looks like itself. */
export function seeded(seed: number): () => number {
  let last = seed;
  return () => (last = (last * 16807) % 2147483647) / 2147483647;
}

export interface Space {
  readonly width: number;
  readonly height: number;
  /** A phone, where the words are under the drawing. */
  readonly narrow: boolean;
  readonly word: string;
  /** How far from the top the sea stops once it covers everything. */
  readonly flood: () => number;
}

export interface Brick {
  readonly x: number;
  readonly width: number;
  /** From 0 to 1, so that no two look the same. */
  readonly tone: number;
}
export interface Row {
  readonly x: number;
  readonly width: number;
  readonly bricks: readonly Brick[];
  gone: boolean;
}
export interface Letter {
  readonly character: string;
  readonly body: Box;
  /** Where its middle belongs. */
  readonly home: number;
  /** Frames in the water. */
  wet: number;
  /** Frames out of its place, once it should stand there. */
  astray: number;
}
export interface Rubble {
  readonly body: Box;
  readonly tone: number;
  /** Frames out of the water, and in it. */
  dry: number;
  wet: number;
}
export interface Chip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly size: number;
  readonly tone: number;
}
type Drop = Omit<Chip, 'tone'>;

/** What there is to hear. Loudness and pitch go from 0 to 1 and from 0 up. */
export interface Noises {
  thud(loudness: number): void;
  crack(): void;
  brick(step: number): void;
  zip(): void;
  twang(): void;
  splash(): void;
}

/**
 * A loan as a tower in the sea, with a heavy word on top. When the price falls the tower sinks, and when
 * nothing is left of it the sea covers everything, unless a net catches the word. It knows nothing about
 * the page: something else draws it and presses its buttons.
 */
export class Tower {
  /** The loan, or `null` while there is none. */
  fall: Fall | null = null;
  /** How much of the price is gone. */
  gone = 0;
  net: 'off' | 'on' | 'used' = 'off';
  /** What the last net paid. */
  paid: Rescue | null = null;
  isOver = false;

  /** Where the sea is when nothing is wrong, and where it is now. */
  ground = 0;
  sea: number | null = null;
  /** The left side of the word, its width, the height of a letter and the top of the whole. */
  left = 0;
  wide = 0;
  cap = 0;
  wordTop = 0;
  /** Pixels in a layer. */
  layer = 80;
  /** Where the scale is. */
  rail = 0;
  /** How far things reach back. */
  deep: readonly [x: number, y: number] = [0, 0];
  space: Space = { width: 0, height: 0, narrow: false, word: '', flood: () => 0 };

  rows: Row[] = [];
  letters: Letter[] = [];
  rubble: Rubble[] = [];
  chips: Chip[] = [];
  drops: Drop[] = [];
  wave: number[] = [];
  #speed: number[] = [];

  /** How much of the tower is over the water, in pixels. */
  height = 0;
  #sinking = 0;
  sway = 0;
  #swaying = 0;
  press = 0;
  #pressing = 0;
  frame = 0;
  readonly posts = { up: 0, open: 0, sag: 0 };
  #crash: { speed: number } | null = null;
  /** The frame of `hold` is the one in which the net throws the word. */
  rescuing: { frames: number; paid: boolean; hold: number } | null = null;
  /** The loan after a payment that somebody really made. */
  #next: Fall | null = null;
  /** Frames until new letters fall. */
  #refill = 0;
  /** The letter that somebody holds, and where. */
  held: { letter: Letter; x: number; y: number } | null = null;

  readonly #world = new World();
  readonly #floor = { box: box({ x: 0, y: 0, width: 1, height: 1, kind: 0, hits: 0 }) };
  readonly #noises: Noises;
  readonly #isStill: boolean;
  /** Told when something changed that the page has to say. */
  readonly #tell: () => void;

  constructor(noises: Noises, isStill: boolean, tell: () => void) {
    this.#noises = noises;
    this.#isStill = isStill;
    this.#tell = tell;
    this.#world.onMeet = (a, b, speed) => {
      const other = a === this.#floor.box ? b : b === this.#floor.box ? a : null;
      if (other?.kind === WORD && speed >= 5.5) this.#land(other, speed);
    };
  }

  /** What was left at the price that the tower was built with. */
  get full(): number {
    return this.fall ? share(this.fall.room) : 0;
  }
  get room(): number {
    return Math.max(0, this.full - this.gone);
  }
  /** What is left, to say it. */
  get roomLeft(): bigint {
    if (!this.fall) return 0n;
    // While the word goes back up, the number goes up with it.
    if (this.rescuing?.paid) return wad(clamp((this.height / this.layer) * LAYER, 0, this.full));
    const left = this.fall.room - wad(this.gone);
    return left > 0n ? left : 0n;
  }
  get price(): bigint {
    return this.fall ? priceAfter(this.fall, wad(Math.min(this.gone, this.full))) : 0n;
  }
  /** The price that starts a liquidation. */
  get line(): bigint {
    return this.fall ? priceAfter(this.fall, this.fall.room) : 0n;
  }
  get isBusy(): boolean {
    return this.rescuing !== null;
  }
  /** The surface of the water. */
  get level(): number {
    return this.sea ?? this.ground;
  }
  get netLine(): number {
    return this.ground - this.heightOf(LIMIT);
  }

  heightOf(room: number): number {
    return (room / LAYER) * this.layer;
  }

  // ---------- what somebody can do ----------

  /** Builds the tower of a loan. While there is none, the letters float. */
  show(fall: Fall | null): void {
    const before = this.fall;
    this.fall = fall;
    this.#calmDown();
    this.net = 'off';
    this.paid = null;
    this.gone = 0;
    this.isOver = false;
    if (fall) this.#fit();
    if (this.#isStill || this.space.width === 0) {
      if (fall?.room === 0n) this.#liquidate();
      this.settle();
    } else if (fall?.room === 0n) {
      this.#liquidate();
    } else if (fall) {
      this.height = -this.layer;
      for (const row of this.rows) row.gone = true;
      // Letters that float are pushed up by the tower. The first ones fall from the sky.
      if (before) this.#dropLetters();
    }
    this.#tell();
  }

  /** Takes this much of the price away, or gives it back. */
  move(gone: number): void {
    if (!this.fall || this.isOver || this.rescuing) return;
    const before = this.room;
    this.gone = clamp(gone, 0, this.full);
    if (this.net === 'on' && this.room <= LIMIT) {
      // A net that was there before catches it at its limit.
      if (before > LIMIT) this.gone = this.full - LIMIT;
      this.#crash = null;
      if (this.#isStill) this.#pay();
      else {
        this.rescuing = { frames: 0, paid: false, hold: HOLD };
        this.#noises.zip();
      }
    } else if (this.gone >= this.full) this.#liquidate();
    if (this.#isStill) this.settle();
  }

  drag(room: number): void {
    this.#crash = null;
    this.move(this.full - room);
  }

  crash(): void {
    if (!this.fall || this.isOver || this.rescuing) return;
    if (this.#isStill) this.move(this.full);
    else this.#crash = { speed: 0 };
  }

  toggleNet(): void {
    if (!this.fall || this.isOver || this.rescuing) return;
    this.net = this.net === 'on' ? (this.paid ? 'used' : 'off') : 'on';
    if (this.net === 'on' && this.room <= LIMIT) this.move(this.gone);
    if (this.#isStill) this.settle();
    this.#tell();
  }

  /** For a loan that falls for real: the net catches the word and holds it until {@link land}. */
  hold(): void {
    if (!this.fall || this.isOver || this.rescuing) return;
    this.net = 'on';
    this.gone = Math.max(0, this.full - LIMIT);
    if (this.#isStill) this.settle();
    else {
      this.rescuing = { frames: 0, paid: false, hold: Infinity };
      this.#noises.zip();
    }
    this.#tell();
  }

  /** The payment arrived, and this is the loan now. */
  land(fall: Fall): void {
    if (!this.rescuing || this.rescuing.paid) {
      this.show(fall);
      return;
    }
    this.#next = fall;
    this.rescuing.hold = Math.max(HOLD, this.rescuing.frames + 1);
  }

  /** Builds the same tower again. */
  again(fall: Fall, withNet: boolean): void {
    this.show(fall);
    if (withNet) this.toggleNet();
  }

  letterAt(x: number, y: number): Letter | undefined {
    return this.letters.find(
      ({ body }) =>
        Math.abs(body.x - x) < body.width / 2 + 6 && Math.abs(body.y - y) < body.height / 2 + 6,
    );
  }

  /** Moves the water. */
  poke(x: number, power: number, wide = 3): void {
    const at = Math.round(x / RIPPLE);
    for (let i = -wide; i <= wide; i++) {
      const speed = this.#speed[at + i];
      if (speed !== undefined) this.#speed[at + i] = speed + power * (1 - Math.abs(i) / (wide + 1));
    }
  }

  surface(x: number): number {
    const at = clamp(Math.round(x / RIPPLE), 0, this.wave.length - 1);
    return this.level + (this.wave[at] ?? 0);
  }

  // ---------- where everything goes ----------

  layout(space: Space): void {
    const isNew = this.space.width === 0;
    this.space = space;
    const { width, height, narrow } = space;
    this.ground = height - (narrow ? 76 : Math.max(92, height * 0.14));
    const count = Math.ceil(width / RIPPLE) + 2;
    this.wave = new Array<number>(count).fill(0);
    this.#speed = new Array<number>(count).fill(0);
    this.#fit();
    this.sea = this.isOver ? space.flood() : this.ground;
    this.settle();
    if (isNew && !this.#isStill && !this.isOver && this.fall) {
      this.height = -this.layer;
      for (const row of this.rows) row.gone = true;
      this.#dropLetters();
    }
  }

  /** Makes the word and the layers as large as the space and the loan allow. */
  #fit(): void {
    const { width, narrow, word } = this.space;
    const label = narrow ? 112 : 136;
    this.left = Math.round(narrow ? Math.max(26, width * 0.06) : width * 0.4);
    const letters = Math.max(1, widthOf(word));
    const wide = narrow
      ? (width - this.left - label - 34) / 1.17
      : Math.min(600, (width - this.left - label - 100) / 1.16);
    const top = narrow ? 124 : 158;
    this.cap = Math.max(20, Math.min(wide / letters, (this.ground - top) * 0.34));
    this.wide = this.cap * letters;
    // A net can leave the tower taller than it was, and that has to fit too.
    const next = this.fall && rescue(this.fall, wad(Math.max(0, this.full - LIMIT)));
    const tallest = Math.max(LAYER, this.full, next ? share(next.fall.room) : 0);
    this.layer = Math.min(80, Math.max(0, this.ground - top - this.cap) / (tallest / LAYER));
    this.wordTop = this.ground - this.cap - this.heightOf(this.full);
    this.deep = [Math.round(this.cap * 0.13), Math.round(this.cap * 0.1)];
    this.rail = Math.round(
      narrow ? width - label - 16 : this.left + this.wide * 1.16 + this.deep[0] + 22,
    );

    const random = seeded(77);
    const rows = Math.ceil(tallest / LAYER) + 2;
    // However many layers there are, the last one is as much wider than the first.
    const step = Math.min(1, 9 / rows) * this.wide;
    this.rows = Array.from({ length: rows }, (_, index) => {
      const x = this.left - 6 - index * step * 0.008 - random() * 5;
      const across = this.wide + 14 + index * step * 0.024 + random() * 9;
      const parts = 3 + (index % 2);
      const cuts = [0];
      for (let i = 1; i < parts; i++) cuts.push((i + (random() - 0.5) * 0.42) / parts);
      return {
        x,
        width: across,
        gone: false,
        bricks: cuts.map((cut, i) => ({
          x: cut * across,
          width: ((cuts[i + 1] ?? 1) - cut) * across,
          tone: random(),
        })),
      };
    });
  }

  /** Puts everything where it ends, without moving. */
  settle(): void {
    if (this.space.width === 0) return;
    this.posts.up = this.net === 'on' ? 1 : 0;
    this.height = this.isOver ? -300 : this.fall ? this.heightOf(this.room) : -this.layer * 1.5;
    this.#sinking = 0;
    this.sea = this.isOver ? this.space.flood() : this.ground;
    this.rows.forEach((row, index) => (row.gone = (index + 0.55) * this.layer > this.height));
    this.#refill = 0;
    this.#makeLetters(false);
  }

  // ---------- one frame ----------

  step(): void {
    this.frame++;
    if (this.#crash) {
      this.#crash.speed += 0.00042;
      this.move(this.gone + this.#crash.speed);
      if (this.isOver) this.#crash = null;
    }
    if (this.rescuing) this.#stepRescue(this.rescuing);
    const isUp =
      this.net === 'on' ||
      (this.rescuing !== null && this.rescuing.frames < this.rescuing.hold + 28);
    this.posts.up += ((isUp ? 1 : 0) - this.posts.up) * 0.14;
    if (this.#refill > 0 && --this.#refill === 0 && !this.isOver) this.#makeLetters(true);

    this.#moveTower();
    this.#moveLetters();
    this.#world.step(GRAVITY);
    this.#moveRubble();
    this.#moveSea();
  }

  #moveTower(): void {
    const { ground, layer, left, wide, rescuing, isOver } = this;
    const isHolding = rescuing !== null && !rescuing.paid;
    const target = isOver
      ? -layer * 3 - 200
      : !this.fall
        ? -layer * 1.5
        : isHolding
          ? rescuing.frames > 7
            ? -layer * 0.7
            : Math.min(this.height, this.heightOf(LIMIT))
          : this.heightOf(this.room);
    const before = this.height;
    const rung = Math.floor(before / layer);
    if (before > target) {
      this.#sinking += 0.85;
      this.height -= this.#sinking;
      if (this.height <= target) {
        if (this.#sinking > 3) {
          this.#swaying += between(-1, 1) * this.#sinking * 0.12;
          for (const x of [left, left + wide]) this.poke(x, this.#sinking * 0.5, 6);
        }
        this.height = target;
        this.#sinking = 0;
      }
    } else {
      this.#sinking = 0;
      // After a net throws the word up, the new layers chase it and never touch it.
      const isChasing =
        rescuing?.paid === true &&
        rescuing.frames < rescuing.hold + 63 &&
        this.letters.some(({ body }) => body.vy < 1);
      const lowest = Math.max(...this.letters.map(({ body }) => body.y + body.height / 2));
      const space = isChasing ? ground - lowest - 14 - before : Infinity;
      this.height += Math.max(0, Math.min(rescuing ? 22 : 15, (target - before) * 0.2, space));
      if (this.height > 0 && Math.floor(this.height / layer) > rung) {
        this.#noises.brick(rung);
        this.#pressing -= 1.2;
        for (const x of [left, left + wide]) this.poke(x, 4, 4);
      }
    }
    this.#pressing = (this.#pressing - this.press * 0.24) * 0.72;
    this.press = clamp(this.press + this.#pressing, -7, 16);
    this.#swaying = (this.#swaying - this.sway * 0.09) * 0.88;
    this.sway += this.#swaying;

    const speed = this.#sinking;
    this.rows.forEach((row, index) => {
      const middle = (index + 0.55) * layer;
      if (!row.gone && middle <= before && middle > this.height) this.#burst(row, speed);
      else if (
        row.gone &&
        this.height >= before &&
        middle < this.height + layer * 1.5 &&
        this.fall &&
        !isOver &&
        !isHolding
      )
        row.gone = false;
    });

    const floor = this.#floor.box;
    const x = left + wide / 2 + this.sway;
    const top = isHolding
      ? this.netLine + this.posts.sag
      : Math.min(ground - this.height + this.press, this.space.height + 400);
    const y = top + floor.height / 2;
    // It goes where it has to, and takes along what stands on it.
    floor.vx = clamp(x - floor.x, -20, 20);
    floor.vy = clamp(y - floor.y, -24, 24);
    floor.x = x;
    floor.y = y;
  }

  #moveLetters(): void {
    const { ground, cap, space, rescuing, isOver } = this;
    const isAfloat = isOver || !this.fall;
    for (const letter of this.letters) {
      const { body, home } = letter;
      if (this.held?.letter === letter) {
        letter.astray = 0;
        body.vx = (this.held.x - body.x) * 0.25;
        body.vy = (this.held.y - body.y) * 0.25;
        continue;
      }
      const depth = body.y + cap * 0.5 - this.surface(body.x);
      if (depth > 0 && !rescuing && (isAfloat || body.y > ground - cap * 0.35)) {
        if (letter.wet === 0) this.#splash(body.x, clamp(body.vy * 0.8, 3, 14));
        letter.wet++;
        body.vy = body.vy * 0.93 - GRAVITY * clamp(depth / (cap * 0.55), 0, 1) * 2;
        body.vx = body.vx * 0.97 + (home - body.x) * 0.0016;
        body.spin =
          body.spin * 0.95 -
          Math.sin(body.angle) * 0.004 +
          Math.sin(this.frame * 0.02 + home) * 0.0003;
      } else {
        letter.wet = 0;
        if (Math.abs(body.angle) < 0.7 && body.y > 0) {
          body.spin -= body.angle * 0.012;
          body.vx += (home - body.x) * 0.003;
        }
      }
      if (!isAfloat) this.#guide(letter);
      // A letter that somebody threw away comes back from above.
      const isLost = body.y > space.height + 300 || body.x < -300 || body.x > space.width + 300;
      if (!isOver && (isLost || (letter.wet > 80 && this.fall && this.height > this.layer / 2))) {
        Object.assign(body, { x: home, y: -cap, vx: 0, vy: 0, angle: 0, spin: 0 });
        letter.wet = 0;
      }
    }
  }

  /** Letters land in any way, but the word has to be read. One that stays out of its place goes back. */
  #guide(letter: Letter): void {
    const { cap, rescuing } = this;
    const { body, home } = letter;
    const turn = Math.atan2(Math.sin(body.angle), Math.cos(body.angle));
    const off = home - body.x;
    if (rescuing) {
      // Nothing gets in the way of a word that a net throws.
      body.hits = rescuing.paid ? TOWER : TOWER | WORD | RUBBLE;
      letter.astray = 0;
      return;
    }
    if (letter.astray <= PATIENCE) {
      const isAstray = Math.abs(turn) > 0.2 || Math.abs(off) > cap * 0.14;
      letter.astray = isAstray ? letter.astray + 1 : 0;
      body.hits = TOWER | WORD | RUBBLE;
      return;
    }
    // It goes over the others and lets itself fall.
    const above = this.ground - this.height - cap * 1.1;
    body.hits = 0;
    body.vx = off * 0.14;
    body.vy = (above - body.y) * 0.14 - GRAVITY;
    body.angle = turn;
    body.spin = -turn * 0.16;
    if (Math.abs(turn) < 0.03 && Math.abs(off) < 2 && Math.abs(above - body.y) < cap * 0.2)
      letter.astray = 0;
  }

  /** Rubble floats for a while, soaks and goes down. */
  #moveRubble(): void {
    const { space, level } = this;
    for (const it of this.rubble) {
      const { body } = it;
      const depth = body.y + body.height / 2 - this.surface(body.x);
      if (depth <= 0) {
        // Some of it comes to rest on the tower, where the word needs the place.
        if (++it.dry > 70) {
          body.hits = 0;
          body.vx += Math.sign(body.x - this.left - this.wide / 2) * 0.7;
        }
        continue;
      }
      if (it.wet === 0) this.#splash(body.x, clamp(body.vy * 0.7, 3, 11));
      it.wet++;
      const lift = clamp((this.isOver ? 1.2 : 1.75) - it.wet * 0.0055, 0.62, 1.75);
      body.vy = body.vy * 0.92 - GRAVITY * clamp(depth / body.height, 0, 1) * lift;
      body.vx *= 0.965;
      body.spin *= 0.95;
    }
    this.rubble = this.rubble.filter(({ body }) => {
      const isHere =
        body.y < level + body.width + body.height + 40 &&
        body.x > -260 &&
        body.x < space.width + 260;
      if (!isHere) this.#world.boxes.delete(body);
      return isHere;
    });
    for (const it of [...this.chips, ...this.drops]) {
      it.vy += 0.45;
      it.x += it.vx;
      it.y += it.vy;
    }
    this.chips = this.chips.filter(({ x, y }) => y < this.surface(x));
    this.drops = this.drops.filter(({ x, y, vy }) => vy < 0 || y < this.surface(x));
  }

  #moveSea(): void {
    const { wave, space, ground, isOver } = this;
    const speeds = this.#speed;
    this.sea =
      this.level + ((isOver ? space.flood() : ground) - this.level) * (isOver ? 0.045 : 0.07);
    const pulls = wave.map(
      (at, i) => ((wave[i - 1] ?? at) + (wave[i + 1] ?? at) - 2 * at) * 0.2 - at * 0.012,
    );
    this.#speed = speeds.map((speed, i) => (speed + (pulls[i] ?? 0)) * 0.972);
    const lowest = (space.height - ground) * 0.24;
    this.wave = wave.map((at, i) =>
      clamp(at + (this.#speed[i] ?? 0), space.narrow ? -26 : -46, lowest),
    );
  }

  // ---------- what happens ----------

  #calmDown(): void {
    this.#crash = null;
    this.rescuing = null;
    this.#next = null;
    this.held = null;
    this.posts.open = 0;
    for (const { body } of this.rubble) this.#world.boxes.delete(body);
    this.rubble = [];
    this.chips = [];
  }

  #liquidate(): void {
    this.isOver = true;
    this.#crash = null;
    this.gone = this.full;
    this.#noises.splash();
    this.poke(this.left + this.wide / 2, 26, 22);
    this.#tell();
  }

  #pay(): void {
    if (!this.fall) return;
    const paid = this.#next ? null : rescue(this.fall, wad(this.gone));
    const next = this.#next ?? paid?.fall;
    if (!next) return;
    this.#next = null;
    this.paid = paid;
    this.fall = next;
    this.gone = 0;
    this.net = 'used';
    this.wordTop = this.ground - this.cap - this.heightOf(this.full);
    if (this.rescuing) this.rescuing.paid = true;
    this.#tell();
  }

  /** The net holds the word, throws it back up, and pays. */
  #stepRescue(rescuing: { frames: number; paid: boolean; hold: number }): void {
    const { posts, left, wide, cap } = this;
    const { hold } = rescuing;
    const at = ++rescuing.frames;
    const sag = Math.min(this.layer, this.heightOf(LIMIT)) * 0.62;
    if (at < hold) {
      posts.open = Math.min(1, at / 9);
      const held = Math.max(0, at - 9);
      posts.sag =
        held > 0
          ? sag * (1 - Math.exp(-held / 10) * Math.cos(held * 0.24)) + Math.sin(at * 1.3) * 1.2
          : 0;
      if (at % 9 === 0) {
        this.poke(left + between(0, wide), 5, 4);
        this.#splash(left + between(0, wide), 3);
      }
    } else {
      const since = at - hold;
      posts.open = 1 - clamp((since - 7) / 12, 0, 1);
      posts.sag = sag * Math.exp(-since / 3.2) * Math.cos(since * 0.95);
    }
    if (at === hold) {
      this.#pay();
      this.height = 0;
      this.#sinking = 0;
      for (const row of this.rows) row.gone = true;
      const high = Math.max(0, this.heightOf(this.full) - this.layer * 0.3 + cap * 1.15);
      const up = Math.sqrt(2 * GRAVITY * high) * 1.04;
      this.letters.forEach(({ body, home }, index) => {
        body.vx = (home - body.x) * 0.03;
        body.vy = -up * (1 + Math.sin(index * 2.1) * 0.06);
        body.spin = between(-0.035, 0.035);
      });
      for (const { body, wet } of this.rubble) {
        if (wet > 0) continue;
        body.vx = Math.sign(body.x - left - wide / 2) * between(5, 11);
        body.vy = -between(9, 17);
      }
      for (let i = 0; i < 6; i++) this.poke(left + (wide * i) / 5, -9, 6);
      this.#noises.twang();
    }
    if (at > hold + 75 && this.height > this.heightOf(this.room) - 1) {
      this.rescuing = null;
      posts.open = 0;
      this.#tell();
    }
  }

  #dropLetters(): void {
    for (const { body } of this.letters) this.#world.boxes.delete(body);
    this.letters = [];
    this.#refill = 25;
  }

  #makeLetters(isFalling: boolean): void {
    const { left, wide, ground, cap, press } = this;
    this.#world.boxes.clear();
    this.rubble = [];
    this.held = null;
    // Wide enough for the word and for what falls on it.
    const floor = box({
      x: left + wide / 2,
      y: ground - this.height + press + 500,
      width: wide + 26,
      height: 1000,
      friction: 0.9,
      kind: TOWER,
      hits: WORD | RUBBLE,
    });
    this.#floor.box = floor;
    this.#world.boxes.add(floor);
    const isAfloat = this.isOver || !this.fall;
    let x = left;
    this.letters = this.space.word.split('').map((character, index) => {
      const width = letterOf(character).width * cap;
      const home = x + width / 2;
      x += width + SPACE * cap;
      const body = box({
        x: home,
        y: isAfloat
          ? this.level - cap * 0.1
          : isFalling
            ? -cap * (1 + index * 0.8)
            : ground - this.height - cap / 2,
        width,
        height: cap,
        angle: isFalling ? between(-0.16, 0.16) : isAfloat ? between(-0.3, 0.3) : 0,
        density: 0.003,
        bounce: 0.22,
        kind: WORD,
        hits: TOWER | WORD | RUBBLE,
      });
      this.#world.boxes.add(body);
      return { character, body, home, wet: 0, astray: 0 };
    });
  }

  /** Something heavy lands on the tower, which gives a little. */
  #land({ x, y, height }: Box, speed: number): void {
    this.#pressing += Math.min(7, speed * 0.32);
    this.#noises.thud(clamp(speed / 22, 0.2, 1));
    for (let i = 0; i < 5; i++) {
      this.chips.push({
        x: x + between(-20, 20),
        y: y + height / 2,
        vx: between(-4, 4),
        vy: -between(1, 4),
        size: between(1.5, 4),
        tone: Math.random(),
      });
    }
  }

  #splash(x: number, power: number): void {
    this.poke(x, power, 3);
    for (let i = 0; i < Math.min(9, 2 + power); i++) {
      this.drops.push({
        x: x + between(-14, 14),
        y: this.surface(x) - 2,
        vx: between(-3, 3),
        vy: -between(2, 5 + power * 0.7),
        size: between(1.5, 5),
      });
    }
  }

  /** A layer breaks: the outer bricks are squeezed out of the sides, and the others burst to the front. */
  #burst(row: Row, speed: number): void {
    row.gone = true;
    const { ground, layer } = this;
    const middle = row.x + row.width / 2;
    row.bricks.forEach((brick, index) => {
      const side = index === 0 ? -1 : index === row.bricks.length - 1 ? 1 : 0;
      const pieces = brick.width > 76 ? 2 : 1;
      for (let piece = 0; piece < pieces; piece++) {
        const width = Math.max(4, brick.width / pieces - 3);
        const isInner = side === 0 || (pieces === 2 && piece === (side < 0 ? 1 : 0));
        const x = isInner
          ? row.x + brick.x + width * (piece + 0.5)
          : side < 0
            ? row.x - width / 2
            : row.x + row.width + width / 2;
        const way = Math.sign(x - middle) || 1;
        const body = box({
          x,
          y: ground - layer * 0.45,
          width,
          height: Math.max(4, layer * 0.9),
          density: 0.002,
          bounce: 0.12,
          kind: isInner ? FRONT : RUBBLE,
          hits: isInner ? RUBBLE | FRONT : TOWER | WORD | RUBBLE | FRONT,
        });
        body.vx = way * between(2, isInner ? 5 : 6 + speed * 0.3);
        body.vy = -between(isInner ? 8 : 5, 11 + speed * 0.5);
        body.spin = way * between(0.01, 0.11);
        this.#world.boxes.add(body);
        this.rubble.push({ body, tone: brick.tone, dry: 0, wet: 0 });
      }
    });
    for (let i = 0; i < 14; i++) {
      this.chips.push({
        x: row.x + between(0, row.width),
        y: ground - between(0, layer * 0.5),
        vx: between(-6, 6),
        vy: -between(3, 11),
        size: between(2, 7),
        tone: Math.random(),
      });
    }
    for (const x of [row.x, row.x + row.width]) this.poke(x, 6, 5);
    this.#swaying += between(-1, 1) * (1.4 + speed * 0.1);
    this.#noises.crack();
  }
}
