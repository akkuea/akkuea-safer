/** Letters cut from slabs, and the flat shapes that everything on the start page is made of. */
export type Point = readonly [x: number, y: number];
export type Shape = readonly Point[];

interface Letter {
  /** As a share of its height. */
  readonly width: number;
  readonly parts: readonly Shape[];
  readonly holes: readonly Shape[];
}

/** `0 0, 1 0, 1 1` as points. */
const shape = (text: string): Shape =>
  text.split(',').map((pair): Point => {
    const [x = 0, y = 0] = pair.trim().split(' ').map(Number);
    return [x, y];
  });

const letter = (width: number, parts: readonly string[], ...holes: readonly string[]): Letter => ({
  width,
  parts: parts.map(shape),
  holes: holes.map(shape),
});

const LETTERS: Readonly<Record<string, Letter>> = {
  A: letter(
    1,
    ['.27 0, .73 0, 1 1, .67 1, .63 .83, .37 .83, .33 1, 0 1'],
    '.465 .27, .535 .27, .585 .59, .415 .59',
  ),
  C: letter(0.88, [
    '.18 0, .88 0, .88 .26, .37 .26, .32 .31, .32 .69, .37 .74, .88 .74, .88 1, .18 1, 0 .82, 0 .18',
  ]),
  E: letter(0.82, [
    '0 0, .82 0, .82 .25, .32 .25, .32 .385, .74 .385, .74 .615, .32 .615, .32 .75, .82 .75, .82 1, 0 1',
  ]),
  F: letter(0.86, ['0 0, .86 0, .86 .25, .32 .25, .32 .4, .76 .4, .76 .64, .32 .64, .32 1, 0 1']),
  I: letter(0.34, ['0 0, .34 0, .34 1, 0 1']),
  L: letter(0.8, ['0 0, .32 0, .32 .75, .8 .75, .8 1, 0 1']),
  R: letter(
    0.92,
    ['0 0, .72 0, .9 .18, .9 .47, .75 .61, .92 1, .57 1, .43 .66, .32 .66, .32 1, 0 1'],
    '.32 .24, .54 .24, .58 .28, .58 .4, .54 .44, .32 .44',
  ),
  S: letter(0.86, [
    '.18 0, .84 0, .84 .25, .36 .25, .32 .29, .32 .34, .36 .38, .68 .38, .86 .56, .86 .82, .68 1, .02 1, .02 .75, .5 .75, .54 .71, .54 .66, .5 .62, .18 .62, 0 .44, 0 .18',
  ]),
  U: letter(0.92, [
    '0 0, .32 0, .32 .69, .37 .74, .55 .74, .6 .69, .6 0, .92 0, .92 .82, .74 1, .18 1, 0 .82',
  ]),
  B: letter(
    0.92,
    ['0 0, .7 0, .87 .17, .87 .38, .77 .49, .92 .62, .92 .83, .74 1, 0 1'],
    '.32 .23, .5 .23, .55 .28, .55 .35, .5 .4, .32 .4',
    '.32 .6, .54 .6, .59 .65, .59 .72, .54 .77, .32 .77',
  ),
  '?': letter(0.72, [
    '0 0, .54 0, .72 .17, .72 .42, .5 .57, .5 .68, .19 .68, .19 .45, .4 .33, .4 .25, 0 .25',
    '.19 .76, .5 .76, .5 1, .19 1',
  ]),
};

const BLANK: Letter = { width: 0.3, parts: [], holes: [] };
export const letterOf = (character: string): Letter => LETTERS[character] ?? BLANK;

/** Between two letters, as a share of their height. */
export const SPACE = 0.07;

/** How wide a word is, as a share of its height. */
export const widthOf = (word: string): number =>
  word.split('').reduce((sum, character) => sum + letterOf(character).width + SPACE, -SPACE);

export const slab = (x: number, y: number, width: number, height: number): Shape => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];

/** Turns a shape around the origin and moves it. */
export function place(points: Shape, x: number, y: number, angle: number): Shape {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return points.map(([px, py]): Point => [x + px * c - py * s, y + px * s + py * c]);
}
