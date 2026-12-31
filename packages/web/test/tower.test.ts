import { describe, expect, test } from 'bun:test';
import { healthFactor, parseWad, WAD } from '@akkuea/safer-core';
import { exampleLookup, startLoan } from '../src/client/example.ts';
import { fallOf, priceAfter, rescue, type Fall } from '../src/client/fall.ts';
import { letterOf, place, slab, widthOf } from '../src/client/letters.ts';
import { en } from '../src/client/messages.en.ts';
import { es } from '../src/client/messages.es.ts';
import { box, touching, World } from '../src/client/physics.ts';
import { Tower, type Noises, type Space } from '../src/client/tower.ts';
import { parse, stringify } from '../src/shared/json.ts';
import { hardCases } from './sandbox.ts';

const NOW = 1_800_000_000;
const start = (() => {
  const fall = fallOf(startLoan());
  if (!fall) throw new Error('the start page has no tower');
  return fall;
})();
const hard = (name: string) => {
  const loan = hardCases(NOW)[name];
  if (loan?.status !== 'valued') throw new Error(`no case ${name}`);
  return fallOf(loan);
};

describe('a loan as a tower', () => {
  test('has as much room as the loan', () => {
    expect(start.way).toEqual({ asset: 'XLM', direction: 'falls' });
    expect(Number(start.room) / Number(WAD)).toBeCloseTo(1 / 3, 6);
    // 1,071 USDC over 18,000 XLM of which three quarters count.
    expect(Number(priceAfter(start, start.room)) / Number(WAD)).toBeCloseTo(1071 / 13500, 6);
  });

  test('knows when the danger is that a price rises', () => {
    const fall = hard('dollars');
    expect(fall?.way).toEqual({ asset: 'XLM', direction: 'rises' });
    if (fall) expect(priceAfter(fall, fall.room)).toBeGreaterThan(fall.usd);
  });

  test('has no room once it is open, and does not exist without a debt', () => {
    expect(hard('open')?.room).toBe(0n);
    expect(hard('noDebt')).toBeNull();
    expect(hard('old')?.old).toBe(true);
  });

  test('travels in an attribute without losing a digit', () => {
    expect(parse(stringify(start))).toEqual(start);
  });
});

describe('a net', () => {
  test('repays until health is 1.5 again, at the price of that moment', () => {
    const paid = rescue(start, start.room - parseWad('0.05'));
    expect(paid?.asset).toBe('USDC');
    expect(Number(paid?.amount) / Number(WAD)).toBeCloseTo(303.45, 2);
    const health = paid && healthFactor(paid.fall.position);
    expect(Number(health) / Number(WAD)).toBeCloseTo(1.5, 3);
    expect(Number(paid?.fall.room) / Number(WAD)).toBeCloseTo(1 / 3, 3);
  });

  test('works for every loan that has a tower', () => {
    for (const loan of exampleLookup(NOW).loans) {
      const fall = loan.status === 'valued' ? fallOf(loan) : null;
      if (!fall) throw new Error('no tower');
      const after = rescue(fall, fall.room / 2n);
      expect(after?.fall.room).toBeGreaterThan(fall.room / 2n);
    }
  });
});

describe('boxes', () => {
  const ground = () => box({ x: 0, y: 100, width: 400, height: 100, kind: 1, hits: 3 });
  const block = (x: number, y: number, angle = 0) =>
    box({ x, y, width: 40, height: 40, angle, density: 0.002, kind: 2, hits: 3 });

  test('touch along a side, at a corner, or not at all', () => {
    expect(touching(ground(), block(0, 31))).toHaveLength(2);
    expect(touching(ground(), block(0, 25, Math.PI / 4))).toHaveLength(1);
    expect(touching(ground(), block(0, 20))).toHaveLength(0);
    expect(touching(ground(), block(500, 20))).toHaveLength(0);
    for (const { normal } of touching(ground(), block(0, 31))) expect(normal[1]).toBeCloseTo(-1);
    for (const { normal } of touching(block(0, 31), ground())) expect(normal[1]).toBeCloseTo(1);
  });

  test('fall, say how hard they land, and come to rest on each other', () => {
    const world = new World();
    const [floor, low, high] = [ground(), block(0, -60), block(6, -160)];
    for (const it of [floor, low, high]) world.boxes.add(it);
    const landings: number[] = [];
    world.onMeet = (_, __, speed) => landings.push(speed);
    for (let frame = 0; frame < 300; frame++) world.step(0.5);
    expect(landings[0]).toBeGreaterThan(5);
    expect(low.y).toBeCloseTo(30, 0);
    expect(Math.abs(high.y + 10)).toBeLessThan(1.5);
    expect(Math.abs(high.vy)).toBeLessThan(0.1);
    expect(floor.y).toBe(100);
  });

  test('of kinds that do not mind each other pass through', () => {
    const world = new World();
    const ghost = box({ x: 0, y: 0, width: 9, height: 9, density: 1, kind: 4, hits: 4 });
    world.boxes.add(ground());
    world.boxes.add(ghost);
    for (let frame = 0; frame < 100; frame++) world.step(0.5);
    expect(ghost.y).toBeGreaterThan(200);
  });
});

test('every word on top is made of letters that exist', () => {
  for (const { tower } of [en, es]) {
    for (const word of [tower.word(true), tower.word(false)]) {
      for (const character of word.split(''))
        expect(letterOf(character).parts.length).toBeGreaterThan(0);
      expect(widthOf(word)).toBeGreaterThan(2);
    }
  }
  expect(letterOf('Z').parts).toEqual([]);
});

const DESKTOP: Space = { width: 1440, height: 810, narrow: false, word: 'FALL?', flood: () => 260 };
const PHONE: Space = { width: 390, height: 700, narrow: true, word: 'FALL?', flood: () => 280 };

function towerIn(space: Space, isStill = false, fall: Fall | null = start) {
  const heard: string[] = [];
  const hear = (name: string) => () => void heard.push(name);
  const noises: Noises = {
    thud: hear('thud'),
    crack: hear('crack'),
    brick: hear('brick'),
    zip: hear('zip'),
    twang: hear('twang'),
    splash: hear('splash'),
  };
  const tower = new Tower(noises, isStill, hear('news'));
  tower.show(fall);
  tower.layout(space);
  const run = (frames: number) => {
    for (let frame = 0; frame < frames; frame++) tower.step();
  };
  /** The letters stand on the tower, in their order. */
  const stands = () =>
    tower.letters.every(
      ({ body, home }) =>
        Math.abs(body.y + tower.cap / 2 - (tower.ground - tower.height + tower.press)) < 6 &&
        Math.abs(body.x - home) < 25,
    );
  return { tower, heard, run, stands };
}

describe.each([
  ['a desktop', DESKTOP],
  ['a phone', PHONE],
])('the tower on %s', (_, space) => {
  test('goes up, and the word lands on it', () => {
    const { tower, heard, run, stands } = towerIn(space);
    expect(tower.letters).toHaveLength(0);
    run(240);
    expect(tower.height).toBeCloseTo(tower.heightOf(1 / 3), 0);
    expect(tower.letters).toHaveLength(5);
    expect(stands()).toBe(true);
    expect(heard).toContain('thud');
    expect(heard).toContain('brick');
    // The word, the tower and the scale fit.
    expect(tower.wordTop).toBeGreaterThan(100);
    expect(tower.rail).toBeLessThan(space.width - 100);
  });

  test('sinks when somebody pulls the price down, and comes back', () => {
    const { tower, heard, run, stands } = towerIn(space);
    run(240);
    tower.drag(0.12);
    run(20);
    expect(tower.rubble.length).toBeGreaterThan(0);
    run(400);
    expect(heard).toContain('crack');
    expect(tower.height).toBeCloseTo(tower.heightOf(0.12), 0);
    expect(Number(tower.roomLeft) / Number(WAD)).toBeCloseTo(0.12);
    expect(stands()).toBe(true);
    expect(tower.rubble).toHaveLength(0);
    tower.drag(1);
    run(240);
    expect(tower.room).toBeCloseTo(1 / 3);
    expect(stands()).toBe(true);
  });

  test('disappears in a crash, and the word floats on the sea', () => {
    const { tower, heard, run } = towerIn(space);
    run(240);
    tower.crash();
    run(300);
    expect(tower.isOver).toBe(true);
    expect(heard).toContain('splash');
    expect(tower.level).toBeCloseTo(space.flood(), 0);
    for (const { body } of tower.letters)
      expect(Math.abs(body.y - tower.level)).toBeLessThan(tower.cap);
    // Nothing brings it back except building it again.
    tower.drag(1);
    tower.crash();
    tower.toggleNet();
    expect(tower.isOver).toBe(true);
    tower.again(start, true);
    expect([tower.isOver, tower.net]).toEqual([false, 'on']);
    run(300);
    expect(tower.height).toBeCloseTo(tower.heightOf(1 / 3), 0);
  });

  test('is caught by a net once, and only once', () => {
    const { tower, heard, run, stands } = towerIn(space);
    run(240);
    tower.toggleNet();
    tower.crash();
    run(70);
    expect(tower.isBusy).toBe(true);
    expect(tower.room).toBeCloseTo(0.05);
    // Nobody can change anything in the middle of it.
    tower.drag(1);
    expect(tower.room).toBeCloseTo(0.05);
    run(500);
    expect(tower.isBusy).toBe(false);
    expect(heard).toContain('zip');
    expect(heard).toContain('twang');
    expect(tower.net).toBe('used');
    expect(tower.paid?.asset).toBe('USDC');
    expect(tower.full).toBeCloseTo(1 / 3, 2);
    expect(stands()).toBe(true);
    tower.crash();
    run(300);
    expect(tower.isOver).toBe(true);
  });
});

describe('a loan that falls for real', () => {
  test('hangs in the net until the payment arrives, and lands on the loan as it is then', () => {
    const { tower, heard, run, stands } = towerIn(DESKTOP);
    run(240);
    tower.toggleNet();
    tower.hold();
    // Much longer than a net that only pretends.
    run(900);
    expect([tower.isBusy, tower.rescuing?.paid]).toEqual([true, false]);
    expect(heard).not.toContain('twang');
    const after = { ...start, room: parseWad('0.21') };
    tower.land(after);
    run(500);
    expect([tower.isBusy, tower.net]).toEqual([false, 'used']);
    expect(tower.fall).toBe(after);
    // Nobody worked out what it paid. The network says that.
    expect(tower.paid).toBeNull();
    expect(tower.full).toBeCloseTo(0.21);
    expect(stands()).toBe(true);
  });

  test('is built again when nothing holds it, or nothing moves', () => {
    const { tower } = towerIn(DESKTOP, true);
    tower.hold();
    expect(tower.height).toBeCloseTo(tower.heightOf(0.05), 3);
    const after = { ...start, room: parseWad('0.21') };
    tower.land(after);
    expect([tower.fall, tower.net]).toEqual([after, 'off']);
    const empty = towerIn(DESKTOP, false, null).tower;
    empty.hold();
    expect(empty.isBusy).toBe(false);
  });
});

test('a net can go up late, and down again', () => {
  const { tower, run } = towerIn(DESKTOP);
  run(240);
  tower.toggleNet();
  tower.toggleNet();
  expect(tower.net).toBe('off');
  tower.drag(0.03);
  tower.toggleNet();
  expect(tower.isBusy).toBe(true);
  run(400);
  expect(tower.net).toBe('used');
  tower.toggleNet();
  tower.toggleNet();
  expect(tower.net).toBe('used');
});

test('while a loan is read the word floats, and then the tower lifts it', () => {
  const { tower, run, stands } = towerIn(DESKTOP, false, null);
  run(200);
  expect(tower.height).toBeLessThan(0);
  expect([tower.room, tower.price, tower.line, tower.roomLeft]).toEqual([0, 0n, 0n, 0n]);
  tower.crash();
  tower.drag(0.1);
  tower.toggleNet();
  expect(tower.net).toBe('off');
  tower.show(start);
  run(300);
  expect(stands()).toBe(true);
});

test('an open loan is under water from the start', () => {
  const { tower, run } = towerIn(DESKTOP, false, hard('open'));
  expect(tower.isOver).toBe(true);
  run(300);
  expect(tower.level).toBeCloseTo(260, 0);
});

test('a letter that somebody throws away comes back', () => {
  const { tower, run, stands } = towerIn(DESKTOP);
  run(240);
  const [letter] = tower.letters;
  if (!letter) throw new Error('no letter');
  expect(tower.letterAt(letter.body.x, letter.body.y)).toBe(letter);
  expect(tower.letterAt(5, 5)).toBeUndefined();
  tower.held = { letter, x: 200, y: 300 };
  run(60);
  expect(letter.body.x).toBeCloseTo(200, 0);
  tower.held = null;
  run(500);
  expect(stands()).toBe(true);
});

test('without motion it shows where everything ends', () => {
  const { tower } = towerIn(PHONE, true);
  expect(tower.height).toBeCloseTo(tower.heightOf(1 / 3), 3);
  tower.toggleNet();
  tower.crash();
  expect([tower.net, tower.isOver]).toEqual(['used', false]);
  tower.crash();
  expect(tower.isOver).toBe(true);
  expect(tower.level).toBe(280);
  tower.again(start, false);
  tower.drag(0.1);
  expect(tower.height).toBeCloseTo(tower.heightOf(0.1), 3);
});

test('turns a slab a quarter around its corner and moves it', () => {
  const turned = place(slab(0, 0, 4, 2), 10, 20, Math.PI / 2);
  expect(turned.map(([x, y]) => [Math.round(x), Math.round(y)])).toEqual([
    [10, 20],
    [10, 24],
    [8, 24],
    [8, 20],
  ]);
});

test.each([
  [en, 'At $0.0794 you could be liquidated', '33.3% left', 'The net paid 303.45 USDC'],
  [es, 'A $0.0794 te pueden liquidar', 'queda 33.3%', 'La red pagó 303.45 USDC'],
])('says in words what the tower shows', ({ tower: t }, lose, left, paid) => {
  expect(t.couldLose('$0.0794')).toBe(lose);
  expect(t.lost('$0.0794')).toEndWith('$0.0794');
  expect(t.left('33.3%')).toBe(left);
  expect(t.paid('303.45 USDC')).toStartWith(paid);
  expect(t.priceOf('XLM')).toEndWith('XLM');
  // What a screen reader says of the handle.
  expect(t.value('$0.1190', '33.3%')).toStartWith(`$0.1190, `);
  expect(t.value('$0.1190', '33.3%')).toContain('33.3%');
  expect(t.word(true)).not.toBe(t.word(false));
  expect(t.crash(true)).not.toBe(t.crash(false));
});
