import { html, trusted, type Html } from './html.ts';

/**
 * A stack of layers on the line where liquidation starts. One layer is always 5% of today's price,
 * and every layer has the same height. The silhouette is the same for every loan, so its width says
 * nothing. Heights are shares of a price, and only pixels depend on them, so a `number` will do.
 */
export interface Stack {
  /** What is left. */
  readonly now: number;
  /** What there was before a price moved. */
  readonly was?: number;
  /** What a repayment or a deposit would give. */
  readonly plan?: number;
  /** Drawn in gray, because the data is old. */
  readonly dim?: boolean;
}

interface Label {
  readonly value: string;
  readonly note: string;
}

export type Drawing =
  /** One loan with an axis and a label for each height. */
  | {
      readonly kind: 'loan';
      readonly stack: Stack;
      readonly now?: Label;
      readonly was?: Label;
      readonly plan?: Label;
      readonly line: string;
    }
  /** Several loans at the same scale. */
  | { readonly kind: 'loans'; readonly stacks: readonly Stack[]; readonly alt: string }
  /** The start page's four large layers. */
  | {
      readonly kind: 'hero';
      readonly stack: Stack;
      readonly now: Label;
      readonly line: string;
      readonly alt: string;
    };

const LAYER = 0.05;
/** Taller stacks are cut here, and three fading lines say that they go on. */
const CAP = 0.5;
/** Between two layers. */
const GAP = 3;
/** How far lost layers slip to the side. */
const SLIP = 12;

/** Where the flare toward the base starts and ends, as shares. */
type Flare = readonly [low: number, high: number];
const FLARE: Flare = [0.03, 0.36];
const HERO_FLARE: Flare = [0.02, 0.17];

const r = (value: number) => Math.round(value * 10) / 10;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Width of the stack at a height: straight on the left, wider toward the base on the right. */
function widthAt(base: number, share: number, [low, high]: Flare): number {
  const k = clamp((share - low) / (high - low), 0, 1);
  return base * (1 - 0.24 * k * k * (3 - 2 * k));
}

const slipOf = ({ now, was = now }: Stack) => Math.min(SLIP, Math.max(0, was - now) * 160);

interface Frame {
  readonly x: number;
  /** Where the line is. */
  readonly ground: number;
  readonly width: number;
  /** Pixels in one layer. */
  readonly layer: number;
  readonly flare: Flare;
}

function drawStack(frame: Frame, stack: Stack): Html[] {
  const { x, ground, width, layer, flare } = frame;
  const now = clamp(stack.now, 0, CAP);
  const was = clamp(stack.was ?? now, now, CAP);
  const plan = clamp(stack.plan ?? 0, 0, CAP);
  const y = (share: number) => ground - (share / LAYER) * layer;

  const slice = (low: number, high: number, kind: string, tone?: number, dx = 0) => {
    const startsLayer = Math.abs(low / LAYER - Math.round(low / LAYER)) < 0.001;
    const bottom = y(low) - (startsLayer && low > 0 ? GAP : 0);
    const top = y(high);
    const height = bottom - top;
    if (height < 0.8) return html``;
    const outlined = kind === 'lost' || kind === 'gained';
    // The stroke fills this again and rounds the corners. A sliver has no room for that.
    const inset = outlined ? 1 : height > 8 ? 2 : 0;
    const steps = Math.max(2, Math.ceil(height / 8));
    const edge = Array.from({ length: steps + 1 }, (_, step) => {
      const at = top + inset + ((height - 2 * inset) * step) / steps;
      const right = widthAt(width, ((ground - at) / layer) * LAYER, flare);
      return `L${r(x + dx + right - inset)} ${r(at)}`;
    });
    const left = r(x + dx + inset);
    const path = `M${left} ${r(bottom - inset)}V${r(top + inset)}${edge.join('')}z`;
    const round = !outlined && inset > 0 ? ' round' : '';
    return html`<path
      class="${kind}${round}"
      ${tone === undefined ? '' : trusted(`style="--tone:${tone}%"`)}
      d="${path}"
    />`;
  };
  const layers = (
    from: number,
    to: number,
    draw: (low: number, high: number, index: number) => Html,
  ) => {
    const drawn: Html[] = [];
    for (let index = Math.floor(from / LAYER + 0.0001); index * LAYER < to - 0.0005; index++) {
      drawn.push(draw(Math.max(from, index * LAYER), Math.min(to, (index + 1) * LAYER), index));
    }
    return drawn;
  };

  const top = r(widthAt(width, CAP, flare));
  const goesOn = [0.7, 0.4, 0.18].map(
    (opacity, index) =>
      html`<path
        class="goes-on"
        opacity="${opacity}"
        d="M${x} ${r(y(CAP) - 7 - index * 6)}h${top}"
      />`,
  );
  return [
    ...layers(was, plan, (low, high) => slice(low, high, 'gained')),
    ...layers(now, was, (low, high) => slice(low, high, 'lost', undefined, slipOf(stack))),
    ...layers(0, now, (low, high, index) =>
      stack.dim
        ? slice(low, high, 'layer dim')
        : slice(low, high, 'layer', 100 - Math.min(index, 9) * 6),
    ),
    ...(stack.now > CAP ? goesOn : []),
  ];
}

const line = (width: number, ground: number) =>
  html`<rect class="ground" x="0" y="${ground}" width="${width}" height="4" />`;

/** Labels to the right, each tied to the top it names, and pushed up when two are close. */
function drawLabels(
  { x, ground, width, layer, flare }: Frame,
  labels: readonly { share: number; label: Label | undefined; slip?: number }[],
): Html[] {
  const left = x + width + 30;
  let previous = ground + 16;
  return labels.flatMap(({ share, label, slip = 0 }) => {
    if (!label) return [];
    const height = clamp(share, 0, CAP);
    const top = r(ground - (height / LAYER) * layer);
    const y = r(Math.min(top + 4, previous - 36, ground - 22));
    previous = y;
    const from = r(x + widthAt(width, height, flare) + slip + 5);
    return [
      html`<path class="leader" d="M${from} ${top}H${left - 14}L${left - 5} ${r(y - 5)}" /><text
          class="figure"
          x="${left}"
          y="${y}"
          >${label.value}</text
        ><text x="${left}" y="${r(y + 16)}">${label.note}</text>`,
    ];
  });
}

const svg = (width: number, height: number, alt: string, content: Html[], kind = '') =>
  html`<svg
    class="${kind}"
    viewBox="0 0 ${width} ${height}"
    width="${width}"
    height="${height}"
    role="img"
    aria-label="${alt}"
  >
    ${content}
  </svg>`;

/** Draws at a width in pixels, so that text keeps its size on any screen. */
export function draw(drawing: Drawing, width: number): Html {
  const small = width < 470;
  switch (drawing.kind) {
    case 'loan': {
      const { stack, now, was, plan } = drawing;
      const layer = small ? 30 : 38;
      const frame: Frame = {
        x: small ? 44 : Math.round(width * 0.13),
        ground: 10 * layer + 58,
        width: small ? Math.round(width * 0.4) : Math.min(250, Math.round(width * 0.42)),
        layer,
        flare: FLARE,
      };
      const { ground } = frame;
      const axis = [1, 2, 3, 4, 5].map((tens) => {
        const y = ground - tens * 2 * layer;
        return html`<path class="axis" d="M38 ${y}H${width}" /><text x="0" y="${y + 4}"
            >${tens * 10}%</text
          >`;
      });
      const said = [now, was, plan].flatMap((label) =>
        label ? [`${label.value} ${label.note}`] : [],
      );
      return svg(
        width,
        ground + 36,
        [drawing.line, ...said].join('. '),
        [
          ...axis,
          ...drawStack(frame, stack),
          ...drawLabels(frame, [
            { share: stack.now, label: now },
            { share: stack.was ?? stack.now, label: was, slip: slipOf(stack) },
            { share: stack.plan ?? 0, label: plan },
          ]),
          line(width, ground),
          html`<text class="starts" x="0" y="${ground + 27}">${drawing.line}</text>`,
        ],
        stack.dim ? 'unsure' : '',
      );
    }
    case 'loans': {
      const { stacks, alt } = drawing;
      const layer = small ? 22 : 28;
      const ground = 10 * layer + 34;
      const column = width / stacks.length;
      const wide = Math.round(Math.min(170, column * 0.66));
      return svg(width, ground + 4, alt, [
        ...stacks.flatMap((stack, index) =>
          drawStack(
            {
              x: Math.round(column * (index + 0.5) - wide / 2),
              ground,
              width: wide,
              layer,
              flare: FLARE,
            },
            stack,
          ),
        ),
        line(width, ground),
      ]);
    }
    case 'hero': {
      const { stack, now } = drawing;
      const layer = small ? 56 : 84;
      const frame: Frame = {
        x: 0,
        ground: 4 * layer + 16,
        width: Math.round(width * (small ? 0.6 : 0.64)),
        layer,
        flare: HERO_FLARE,
      };
      return svg(width, frame.ground + 36, drawing.alt, [
        ...drawStack(frame, stack),
        ...drawLabels(frame, [{ share: stack.now, label: now }]),
        line(width, frame.ground),
        html`<text class="starts" x="0" y="${frame.ground + 27}">${drawing.line}</text>`,
      ]);
    }
  }
}

/** The drawing with its heights partway from an earlier one: `progress` goes from 0 to 1. */
export function between(from: Drawing, to: Drawing, progress: number): Drawing {
  const eased = 1 - (1 - progress) ** 3;
  const mix = (a: number, b: number) => a + (b - a) * eased;
  const blend = (a: Stack | undefined, b: Stack): Stack => {
    if (!a) return b;
    const now = mix(a.now, b.now);
    return {
      ...b,
      now,
      was: mix(a.was ?? a.now, b.was ?? b.now),
      plan: mix(a.plan ?? 0, b.plan ?? 0),
    };
  };
  if (to.kind === 'loans') {
    if (from.kind !== 'loans') return to;
    return { ...to, stacks: to.stacks.map((stack, index) => blend(from.stacks[index], stack)) };
  }
  return from.kind === to.kind ? { ...to, stack: blend(from.stack, to.stack) } : to;
}
