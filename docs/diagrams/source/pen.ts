/** The few shapes that the diagrams are made of, in the colors of the web app. */

export interface Theme {
  readonly ground: string;
  readonly panel: string;
  readonly raised: string;
  readonly line: string;
  readonly edge: string;
  readonly soft: string;
  readonly ink: string;
  readonly signal: string;
}

/** Black, white, and orange only for what goes wrong. */
export const themes = {
  light: {
    ground: '#ffffff',
    panel: '#fafafa',
    raised: '#eeeeee',
    line: '#d9d9d9',
    edge: '#858585',
    soft: '#5c5c5c',
    ink: '#0a0a0a',
    signal: '#c93400',
  },
  dark: {
    ground: '#000000',
    panel: '#0c0c0c',
    raised: '#1c1c1c',
    line: '#333333',
    edge: '#7a7a7a',
    soft: '#a3a3a3',
    ink: '#fafafa',
    signal: '#ff6431',
  },
} as const satisfies Record<string, Theme>;

/** A name, and not a hex value, so that one drawing serves both themes. */
export type Color = keyof Theme;
type Point = readonly [x: number, y: number];

// An image on GitHub cannot load a font, so these are the ones that people already have.
const SANS = "Inter, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const MONO = "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

export type Pen = ReturnType<typeof createPen>;

export function createPen(theme: Theme) {
  const drawn: string[] = [];
  const add = (markup: string) => {
    drawn.push(markup);
  };

  const text = (
    x: number,
    y: number,
    content: string,
    options: {
      size?: number;
      weight?: 400 | 600;
      color?: Color;
      anchor?: 'start' | 'middle' | 'end';
      mono?: boolean;
    } = {},
  ) => {
    const { size = 15, weight = 400, color = 'ink', anchor = 'start', mono = false } = options;
    add(
      `<text x="${x}" y="${y}" font-family="${mono ? MONO : SANS}" font-size="${size}" font-weight="${weight}" fill="${theme[color]}" text-anchor="${anchor}">${escape(content)}</text>`,
    );
  };

  const rect = (
    [x, y]: Point,
    [width, height]: Point,
    options: { fill?: Color; stroke?: Color; dashed?: boolean; radius?: number } = {},
  ) => {
    const { fill, stroke, dashed = false, radius = 8 } = options;
    add(
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill ? theme[fill] : 'none'}"${stroke ? ` stroke="${theme[stroke]}" stroke-width="1.5"` : ''}${dashed ? ' stroke-dasharray="4 4"' : ''}/>`,
    );
  };

  /** A box with a title and a few quiet lines under it. */
  const box = (
    [x, y]: Point,
    [width, height]: Point,
    title: string,
    lines: readonly string[] = [],
    { solid = false, dashed = false }: { solid?: boolean; dashed?: boolean } = {},
  ) => {
    rect([x, y], [width, height], {
      fill: solid ? 'ink' : 'ground',
      stroke: solid ? 'ink' : 'edge',
      dashed,
    });
    const start = y + height / 2 - (lines.length * 19) / 2 + 5;
    text(x + 16, start, title, { weight: 600, color: solid ? 'ground' : 'ink' });
    lines.forEach((line, index) => {
      text(x + 16, start + 20 + index * 19, line, { size: 13, color: solid ? 'line' : 'soft' });
    });
  };

  /** An area that belongs to somebody. */
  const area = ([x, y]: Point, [width, height]: Point, title: string) => {
    rect([x, y], [width, height], { fill: 'panel', stroke: 'line', radius: 12 });
    text(x + 16, y + 28, title, { size: 13, weight: 600, color: 'soft' });
  };

  const arrow = (
    points: readonly [Point, ...Point[], Point],
    { color = 'ink', dashed = false }: { color?: Color; dashed?: boolean } = {},
  ) => {
    const [x, y] = points[points.length - 1] ?? points[0];
    const [fromX, fromY] = points[points.length - 2] ?? points[0];
    const angle = Math.atan2(y - fromY, x - fromX);
    const back = (turn: number): string =>
      [x - 9 * Math.cos(angle + turn), y - 9 * Math.sin(angle + turn)]
        .map((value) => value.toFixed(1))
        .join(' ');
    const path = points.map((point) => point.join(' ')).join('L');
    add(
      `<path d="M${path}" fill="none" stroke="${theme[color]}" stroke-width="1.5"${dashed ? ' stroke-dasharray="4 4"' : ''}/>`,
    );
    add(`<path d="M${back(0.45)}L${x} ${y}L${back(-0.45)}z" fill="${theme[color]}"/>`);
  };

  const line = (from: Point, to: Point, color: Color, width = 1.5, dashed = false) => {
    add(
      `<path d="M${from.join(' ')}L${to.join(' ')}" stroke="${theme[color]}" stroke-width="${width}"${dashed ? ' stroke-dasharray="4 4"' : ''}/>`,
    );
  };

  /** One layer of a loan: straight on the left, wider toward the bottom on the right. */
  const layer = (
    [x, y]: Point,
    [top, bottom, height]: readonly [number, number, number],
    kind: 'left' | 'lost' | 'gained',
  ) => {
    const look = {
      left: `fill="${theme.ink}"`,
      lost: `fill="none" stroke="${theme.signal}" stroke-width="1.5"`,
      gained: `fill="${theme.raised}" stroke="${theme.edge}" stroke-width="1.5" stroke-dasharray="3 4"`,
    }[kind];
    add(
      `<path d="M${x} ${y}h${top}L${x + bottom} ${y + height}H${x}z" stroke-linejoin="round" ${look}/>`,
    );
  };

  return {
    text,
    rect,
    box,
    area,
    arrow,
    line,
    layer,
    finish: (width: number, height: number, title: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(title)}">
<title>${escape(title)}</title>
<rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="12" fill="${theme.ground}" stroke="${theme.line}" stroke-width="1.5"/>
${drawn.join('\n')}
</svg>
`,
  };
}
