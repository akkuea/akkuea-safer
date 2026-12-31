/**
 * Boxes that fall, hit each other and come to rest, for the drawing of the start page. Lengths are pixels
 * and time is frames. It knows only boxes, because every block and every letter is one.
 */
export interface Box {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  spin: number;
  readonly width: number;
  readonly height: number;
  /** One over the mass, and over the resistance to turning. Zero never moves. */
  readonly lightness: number;
  readonly looseness: number;
  readonly friction: number;
  readonly bounce: number;
  /** What it is, and what it hits, as bits. Two boxes touch when each hits the other. */
  readonly kind: number;
  hits: number;
}

type Settings = Pick<Box, 'x' | 'y' | 'width' | 'height' | 'kind' | 'hits'> &
  Partial<Pick<Box, 'angle' | 'friction' | 'bounce'>> & { density?: number };

/** Without a density it never moves by itself. */
export function box({ density = 0, ...settings }: Settings): Box {
  const { width, height } = settings;
  const mass = density * width * height;
  return {
    angle: 0,
    vx: 0,
    vy: 0,
    spin: 0,
    friction: 0.7,
    bounce: 0.1,
    lightness: mass > 0 ? 1 / mass : 0,
    looseness: mass > 0 ? 12 / (mass * (width ** 2 + height ** 2)) : 0,
    ...settings,
  };
}

type Point = readonly [x: number, y: number];

interface Contact {
  readonly a: Box;
  readonly b: Box;
  readonly point: Point;
  /** From `a` to `b`. */
  readonly normal: Point;
  readonly depth: number;
}

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The two directions of the sides of a box, with half of its size along each. */
const sidesOf = ({ angle, width, height }: Box): readonly (readonly [Point, number])[] => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [
    [[c, s], width / 2],
    [[-s, c], height / 2],
  ];
};

/** Where two boxes touch: nowhere, at a corner, or at both ends of a side. */
export function touching(a: Box, b: Box): Contact[] {
  const between: Point = [b.x - a.x, b.y - a.y];
  const reach = (a.width + a.height + b.width + b.height) / 2;
  if (Math.abs(between[0]) > reach || Math.abs(between[1]) > reach) return [];

  // Two boxes are apart when they are apart along the side of one of them.
  let best: { gap: number; own: boolean; normal: Point; half: number } | undefined;
  for (const own of [true, false]) {
    const other = sidesOf(own ? b : a);
    for (const [side, half] of sidesOf(own ? a : b)) {
      const along = dot(between, side);
      const thick = other.reduce((sum, [axis, size]) => sum + Math.abs(dot(axis, side)) * size, 0);
      const gap = Math.abs(along) - half - thick;
      if (gap > 0) return [];
      // A little stubborn, so that a box at rest does not change its mind every frame.
      if (!best || gap > best.gap * 0.95 + 0.05) {
        const way = (along < 0 ? -1 : 1) * (own ? 1 : -1);
        best = { gap, own, normal: [side[0] * way, side[1] * way], half };
      }
    }
  }
  if (!best) return [];

  // The side of the other box that faces this one, cut to what lies in front of it.
  const { own, normal, half } = best;
  const [face, other] = own ? [a, b] : [b, a];
  const across: Point = [-normal[1], normal[0]];
  const wide = sidesOf(face).reduce(
    (most, [axis, size]) => (Math.abs(dot(axis, across)) > 0.7 ? size : most),
    0,
  );
  const [first, second] = [...sidesOf(other)].sort(
    ([p], [q]) => Math.abs(dot(q, normal)) - Math.abs(dot(p, normal)),
  );
  if (!first || !second) return [];
  const way = dot(first[0], normal) > 0 ? -1 : 1;
  const ends = [-1, 1].map((end): Point => [
    other.x - face.x + first[0][0] * first[1] * way + second[0][0] * second[1] * end,
    other.y - face.y + first[0][1] * first[1] * way + second[0][1] * second[1] * end,
  ]);
  const [from = [0, 0], to = [0, 0]] = ends;
  const [start, stop] = [dot(from, across), dot(to, across)];
  return [start, stop].flatMap((at) => {
    const share = start === stop ? 0 : (clamp(at, -wide, wide) - start) / (stop - start);
    if (share < 0 || share > 1) return [];
    const x = from[0] + (to[0] - from[0]) * share;
    const y = from[1] + (to[1] - from[1]) * share;
    const depth = half - dot([x, y], normal);
    if (depth < 0) return [];
    return [
      {
        a,
        b,
        point: [face.x + x, face.y + y] as const,
        normal: own ? normal : ([-normal[0], -normal[1]] as const),
        depth,
      },
    ];
  });
}

const ROUNDS = 10;
/** How deep boxes may rest in each other, which keeps them from trembling. */
const SLACK = 0.5;
const AIR = 0.99;

function push({ a, b, point }: Contact, x: number, y: number): void {
  a.vx -= x * a.lightness;
  a.vy -= y * a.lightness;
  a.spin -= ((point[0] - a.x) * y - (point[1] - a.y) * x) * a.looseness;
  b.vx += x * b.lightness;
  b.vy += y * b.lightness;
  b.spin += ((point[0] - b.x) * y - (point[1] - b.y) * x) * b.looseness;
}

/** How fast `b` leaves `a` at the point where they touch. */
const leaving = ({ a, b, point: [x, y] }: Contact): Point => [
  b.vx - b.spin * (y - b.y) - a.vx + a.spin * (y - a.y),
  b.vy + b.spin * (x - b.x) - a.vy - a.spin * (x - a.x),
];

/** How much a push of one in some direction changes the speed in that direction. */
const ease = ({ a, b, point: [x, y] }: Contact, way: Point) =>
  [a, b].reduce(
    (sum, { x: cx, y: cy, lightness, looseness }) =>
      sum + lightness + ((x - cx) * way[1] - (y - cy) * way[0]) ** 2 * looseness,
    0,
  );

export class World {
  readonly boxes = new Set<Box>();
  #touched = new Set<string>();
  readonly #names = new WeakMap<Box, number>();
  #next = 0;

  /** Called when two boxes meet, with how fast they came together. */
  onMeet: ((a: Box, b: Box, speed: number) => void) | undefined;

  /** One frame. */
  step(gravity: number): void {
    const boxes = [...this.boxes];
    for (const it of boxes) {
      if (it.lightness === 0) continue;
      it.vx *= AIR;
      it.vy = it.vy * AIR + gravity;
      it.spin *= AIR;
    }

    const contacts: Contact[] = [];
    const now = new Set<string>();
    boxes.forEach((a, index) => {
      for (const b of boxes.slice(index + 1)) {
        if (a.lightness + b.lightness === 0 || !(a.hits & b.kind) || !(b.hits & a.kind)) continue;
        const found = touching(a, b);
        const [first] = found;
        if (!first) continue;
        contacts.push(...found);
        const pair = `${this.#nameOf(a)} ${this.#nameOf(b)}`;
        now.add(pair);
        if (!this.#touched.has(pair)) this.onMeet?.(a, b, -dot(leaving(first), first.normal));
      }
    });
    this.#touched = now;

    const work = contacts.map((contact) => {
      const { a, b, normal, depth } = contact;
      const across: Point = [-normal[1], normal[0]];
      const speed = -dot(leaving(contact), normal);
      const back = speed > 3 ? speed * Math.max(a.bounce, b.bounce) : 0;
      return {
        contact,
        across,
        wanted: Math.max(back, Math.max(0, depth - SLACK) * 0.2),
        grip: Math.sqrt(a.friction * b.friction),
        easeOut: ease(contact, normal),
        easeAcross: ease(contact, across),
        out: 0,
        sideways: 0,
      };
    });
    for (let round = 0; round < ROUNDS; round++) {
      for (const it of work) {
        const { contact, across } = it;
        const { normal } = contact;
        const out = Math.max(0, it.out + (it.wanted - dot(leaving(contact), normal)) / it.easeOut);
        push(contact, normal[0] * (out - it.out), normal[1] * (out - it.out));
        it.out = out;
        const most = out * it.grip;
        const sideways = clamp(
          it.sideways - dot(leaving(contact), across) / it.easeAcross,
          -most,
          most,
        );
        const more = sideways - it.sideways;
        push(contact, across[0] * more, across[1] * more);
        it.sideways = sideways;
      }
    }

    for (const it of boxes) {
      if (it.lightness === 0) continue;
      it.x += it.vx;
      it.y += it.vy;
      it.angle += it.spin;
    }
  }

  #nameOf(it: Box): number {
    const known = this.#names.get(it);
    if (known !== undefined) return known;
    this.#names.set(it, ++this.#next);
    return this.#next;
  }
}
