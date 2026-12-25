import { describe, expect, test } from 'bun:test';
import { between, draw, type Drawing, type Stack } from '../src/client/drawing.ts';

const loan = (stack: Stack): Drawing => ({
  kind: 'loan',
  stack,
  now: { value: '12.5%', note: 'now' },
  line: 'Liquidation starts at $1',
});
const count = (text: string, kind: string) => text.split(`class="${kind}`).length - 1;
/** The top of every layer of a kind, in pixels above the line. */
const tops = (text: string, kind: string, ground: number) =>
  [...text.matchAll(new RegExp(`class="${kind}[^>]* d="M[\\d.]+ [\\d.]+V([\\d.]+)`, 'g'))].map(
    ([, y]) => ground - Number(y),
  );

describe('a loan', () => {
  test('has one layer for every 5%, all the same height, and a part of one on top', () => {
    const { text } = draw(loan({ now: 0.125 }), 320);
    expect(count(text, 'layer')).toBe(3);
    // Layers are 30 pixels at this size. The edge of a layer is drawn 2 pixels inside it.
    expect(tops(text, 'layer', 358)).toEqual([28, 58, 73]);
  });

  test('keeps the same height for the same room, whatever else is drawn', () => {
    const alone = tops(draw(loan({ now: 0.1 }), 320).text, 'layer', 358);
    const more = draw(loan({ now: 0.1, was: 0.2, plan: 0.3 }), 320).text;
    expect(tops(more, 'layer', 358)).toEqual(alone);
    expect(count(more, 'lost')).toBe(2);
    expect(count(more, 'gained')).toBe(2);
  });

  test('has nothing left to draw at the line', () => {
    expect(count(draw(loan({ now: 0 }), 320).text, 'layer')).toBe(0);
  });

  test('says that it goes on when it is taller than the drawing', () => {
    const { text } = draw(loan({ now: 0.72 }), 900);
    expect(count(text, 'layer')).toBe(10);
    expect(count(text, 'goes-on')).toBe(3);
  });

  test('says in words what it shows', () => {
    expect(draw(loan({ now: 0.125 }), 320).text).toContain(
      'aria-label="Liquidation starts at $1. 12.5% now"',
    );
  });
});

test('several loans share one scale', () => {
  const { text } = draw(
    { kind: 'loans', alt: 'Loans', stacks: [{ now: 0.05 }, { now: 0.15, dim: true }] },
    600,
  );
  expect(count(text, 'layer round')).toBe(1);
  expect(count(text, 'layer dim')).toBe(3);
});

test('the start page shows the same layers, larger, in both sizes', () => {
  const hero = (now: number): Drawing => ({
    kind: 'hero',
    alt: 'Four layers',
    stack: { now, was: 0.2 },
    now: { value: '15%', note: 'left' },
    line: 'Liquidation starts here',
  });
  for (const width of [320, 700]) {
    const { text } = draw(hero(0.15), width);
    expect([count(text, 'layer'), count(text, 'lost')]).toEqual([3, 1]);
    expect(text).toContain('aria-label="Four layers"');
  }
  expect(between(hero(0.2), hero(0.1), 0)).toMatchObject({ stack: { now: 0.2 } });
});

describe('moving from one drawing to another', () => {
  const from = loan({ now: 0.2 });
  const to = loan({ now: 0.1, was: 0.2 });

  test('starts at the first and ends at the second', () => {
    expect(between(from, to, 0)).toMatchObject({ stack: { now: 0.2, was: 0.2 } });
    expect(between(from, to, 1)).toMatchObject({ stack: { now: 0.1, was: 0.2 } });
  });

  test('jumps when there is nothing to move', () => {
    const other: Drawing = { kind: 'loans', alt: '', stacks: [{ now: 0.3 }] };
    expect(between(from, other, 0.5)).toBe(other);
    const more: Drawing = { kind: 'loans', alt: '', stacks: [{ now: 0.1 }, { now: 0.4 }] };
    expect(between(other, more, 0)).toMatchObject({ stacks: [{ now: 0.3 }, { now: 0.4 }] });
  });
});
