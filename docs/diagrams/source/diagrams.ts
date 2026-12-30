import { createPen, themes, type Color, type Pen } from './pen.ts';

interface Diagram {
  /** What it says, for whoever cannot see it. */
  readonly title: string;
  readonly size: readonly [width: number, height: number];
  readonly draw: (pen: Pen) => void;
}

/** Four layers, from the bottom: how wide each is at its top and at its bottom. */
const SHAPE = [
  [150, 160],
  [136, 149],
  [124, 135],
  [118, 123],
] as const;
const LAYER = 34;

/** A stack that stands on the line at `ground`. The lost layers slip to the side. */
function stack(
  pen: Pen,
  x: number,
  ground: number,
  { left, lost = 0, gained = 0 }: { left: number; lost?: number; gained?: number },
) {
  SHAPE.slice(0, left + lost + gained).forEach(([top, bottom], index) => {
    const kind = index < left ? 'left' : index < left + lost ? 'lost' : 'gained';
    const slip = kind === 'lost' ? 14 : 0;
    pen.layer([x + slip, ground - (index + 1) * LAYER], [top, bottom, LAYER - 4], kind);
  });
}

export const diagrams = {
  idea: {
    title:
      'A loan has room above the line where liquidation starts. When the price falls, it loses room. If nobody acts, others sell the collateral. With Safer, the borrower sees it coming and repays or adds collateral in time.',
    size: [960, 400],
    draw: (pen) => {
      const ground = 262;
      const columns = [36, 270, 504, 738] as const;
      const said = [
        ['Today', 'The price can fall 20%', 'before liquidation starts.'],
        ['The price falls 15%', 'Three layers are gone.', 'Nothing warns you.'],
        ['Nobody acts', 'Others sell the collateral', 'and keep part of it.'],
        ['With Safer', 'You saw it coming, and repay', 'just enough to get room back.'],
      ] as const;
      columns.forEach((x, index) => {
        const [title = '', ...lines] = said[index] ?? [];
        pen.text(x, 48, title, { size: 17, weight: 600 });
        lines.forEach((line, row) => {
          pen.text(x, 72 + row * 19, line, { size: 13, color: 'soft' });
        });
      });
      stack(pen, columns[0], ground, { left: 4 });
      stack(pen, columns[1], ground, { left: 1, lost: 3 });
      stack(pen, columns[2], ground, { left: 0, lost: 4 });
      stack(pen, columns[3], ground, { left: 1, gained: 2 });
      pen.line([24, ground + 2], [936, ground + 2], 'signal', 4);
      pen.text(36, ground + 30, 'Liquidation starts at this line', {
        weight: 600,
        color: 'signal',
      });
      const legend = [
        ['left', 'Room left'],
        ['lost', 'Room lost'],
        ['gained', 'Room gained by repaying or adding collateral'],
      ] as const;
      legend.forEach(([kind, name], index) => {
        const x = 36 + index * 130;
        pen.layer([x, 344], [16, 18, 14], kind);
        pen.text(x + 28, 356, name, { size: 13, color: 'soft' });
      });
      pen.text(924, 356, 'One layer is a 5% move in price', {
        size: 13,
        color: 'soft',
        anchor: 'end',
      });
    },
  },

  system: {
    title:
      'The browser sends an address to the Safer server. The server reads the contracts of XOXNO and Blend through four public Stellar servers, in order, and answers with every figure.',
    size: [960, 560],
    draw: (pen) => {
      pen.area([24, 24], [200, 512], 'Your browser');
      pen.box([40, 72], [168, 92], 'Address', ['or a XOXNO account.', 'No wallet, no key.']);
      pen.box([40, 236], [168, 130], 'The pages', [
        'How far it can fall',
        'What if prices move',
        'What fixes it',
        'What it would cost',
      ]);
      pen.text(40, 420, 'Works with no', { size: 13, color: 'soft' });
      pen.text(40, 439, 'account, in English', { size: 13, color: 'soft' });
      pen.text(40, 458, 'and Spanish.', { size: 13, color: 'soft' });

      pen.area([272, 24], [264, 512], 'Safer');
      pen.box([288, 72], [232, 92], 'Finds the loans', [
        'of that address, in both',
        'protocols, up to ten accounts',
      ]);
      pen.box([288, 204], [108, 76], 'xoxno', ['reads its', 'accounts']);
      pen.box([412, 204], [108, 76], 'blend', ['reads its', 'positions']);
      pen.box([288, 320], [232, 76], 'One ledger', [
        'every figure of a loan is from',
        'the same moment, or it restarts',
      ]);
      pen.box(
        [288, 436],
        [232, 76],
        'Exact math',
        ['whole numbers, with the', "contract's own rounding"],
        { solid: true },
      );
      pen.arrow([
        [342, 166],
        [342, 202],
      ]);
      pen.arrow([
        [466, 166],
        [466, 202],
      ]);
      pen.arrow([
        [342, 282],
        [342, 318],
      ]);
      pen.arrow([
        [466, 282],
        [466, 318],
      ]);
      pen.arrow([
        [404, 398],
        [404, 434],
      ]);

      pen.area([568, 24], [184, 512], 'Public servers');
      ['Gateway', 'Ankr', 'SorobanRPC', 'Lightsail'].forEach((name, index) => {
        const y = 72 + index * 104;
        pen.box([584, y], [152, 56], `${index + 1}. ${name}`, [], { dashed: index > 0 });
        if (index > 0) {
          pen.arrow(
            [
              [660, y - 46],
              [660, y - 2],
            ],
            { color: 'signal', dashed: true },
          );
        }
      });
      pen.text(584, 474, 'The next one', { size: 13, color: 'signal' });
      pen.text(584, 493, 'when one fails', { size: 13, color: 'signal' });

      pen.area([784, 24], [152, 512], 'Stellar');
      pen.box([800, 72], [120, 92], 'XOXNO', ['its controller', 'contract']);
      pen.box([800, 204], [120, 92], 'Blend v2.1', ['its Fixed pool', 'contract']);
      pen.box([800, 336], [120, 92], 'Oracles', ['the prices that', 'each one uses']);
      pen.text(800, 474, 'Mainnet:', { size: 13, color: 'soft' });
      pen.text(800, 493, 'it only reads', { size: 13, color: 'soft' });

      pen.arrow([
        [210, 118],
        [286, 118],
      ]);
      pen.arrow([
        [286, 474],
        [248, 474],
        [248, 301],
        [210, 301],
      ]);
      pen.arrow([
        [522, 358],
        [552, 358],
        [552, 100],
        [582, 100],
      ]);
      pen.arrow([
        [754, 118],
        [782, 118],
      ]);
      pen.arrow([
        [754, 250],
        [782, 250],
      ]);
      pen.arrow([
        [754, 382],
        [782, 382],
      ]);
    },
  },

  ledger: {
    title:
      'Safer reads a loan at ledger 100. Halfway, the first server fails, and the second answers the same question. Its answer is also about ledger 100, so it counts. An answer about ledger 101 would make the read start over.',
    size: [960, 520],
    draw: (pen) => {
      const [safer, first, second] = [150, 480, 810];
      const lanes = [
        [safer, 'Safer'],
        [first, 'First server'],
        [second, 'Next server'],
      ] as const;
      lanes.forEach(([x, name], index) => {
        pen.line([x, 76], [x, 420], 'line', 1.5, true);
        pen.rect([x - 90, 32], [180, 44], {
          fill: index === 0 ? 'ink' : 'ground',
          stroke: index === 0 ? 'ink' : 'edge',
        });
        pen.text(x, 59, name, {
          weight: 600,
          anchor: 'middle',
          color: index === 0 ? 'ground' : 'ink',
        });
      });
      const message = (from: number, to: number, y: number, said: string, fails = false) => {
        const step = from < to ? 6 : -6;
        pen.arrow(
          [
            [from + step, y],
            [to - step, y],
          ],
          fails ? { color: 'signal', dashed: true } : { dashed: from > to },
        );
        const middle = to > first || from > first ? (first + second) / 2 : (from + to) / 2;
        pen.text(middle, y - 9, said, {
          size: 13,
          anchor: 'middle',
          color: fails ? 'signal' : 'ink',
        });
      };
      message(safer, first, 122, 'Which ledger is the latest?');
      message(first, safer, 162, 'Ledger 100');
      message(safer, first, 212, 'What does this loan hold and owe?');
      message(first, safer, 252, 'Its amounts, at ledger 100');
      message(safer, first, 302, 'At what prices?');
      message(first, safer, 342, 'No answer', true);
      message(safer, second, 380, 'At what prices?');
      message(second, safer, 416, 'The prices, at ledger 100');
      pen.box([36, 444], [430, 52], 'Same ledger: the loan is complete', [], { solid: true });
      pen.rect([494, 444], [430, 52], { stroke: 'signal' });
      pen.text(510, 475, 'Another ledger: start over, mix nothing', {
        weight: 600,
        color: 'signal',
      });
    },
  },

  net: {
    title:
      'How a safety net works. The borrower signs one repayment and keeps the loan, the money and the keys. Anyone can hold the signature and look at the loan. When health falls below the limit, they send it. Stellar checks it, and XOXNO or Blend takes the payment from the wallet of the borrower. Stellar refuses another amount, another loan, a second use, a late one and a cancelled one.',
    size: [960, 520],
    draw: (pen) => {
      pen.area([24, 24], [280, 330], '1. The borrower, today');
      pen.box(
        [44, 72],
        [240, 112],
        'Signs one repayment',
        ['of this debt, this much,', 'until this date'],
        {
          solid: true,
        },
      );
      pen.box([44, 228], [240, 106], 'Keeps everything', [
        'the loan stays where it is,',
        'the money in the wallet, and',
        'the key where it was',
      ]);

      pen.area([340, 24], [280, 330], '2. Anyone who watches');
      pen.box([360, 72], [240, 112], 'Holds the signature', [
        'no key and no permission:',
        'a page, a friend or a computer',
      ]);
      pen.box([360, 228], [240, 106], 'Looks at the loan', [
        'as long as health is above',
        'the limit, nothing happens',
      ]);

      pen.area([656, 24], [280, 330], '3. When health falls below it');
      pen.box([676, 72], [240, 112], 'Stellar checks it', [
        'the signature has to fit the',
        'payment, once and in time',
      ]);
      pen.box([676, 228], [240, 106], 'XOXNO or Blend', [
        'takes the payment from the',
        'wallet, and health goes up',
      ]);

      pen.arrow([
        [286, 128],
        [358, 128],
      ]);
      pen.arrow([
        [480, 186],
        [480, 226],
      ]);
      pen.arrow(
        [
          [602, 281],
          [638, 281],
          [638, 128],
          [674, 128],
        ],
        { color: 'signal' },
      );
      pen.arrow([
        [796, 186],
        [796, 226],
      ]);

      pen.text(24, 396, 'Stellar refuses', { weight: 600, color: 'signal' });
      const refused = [
        ['Another amount', 'even one unit more'],
        ['Another loan', 'or another contract'],
        ['A second time', 'it pays once'],
        ['Too late', 'after its date'],
        ['Once cancelled', 'by its owner'],
      ] as const;
      refused.forEach(([name, why], index) => {
        const x = 24 + index * 184;
        pen.rect([x, 414], [176, 76], { stroke: 'signal' });
        pen.text(x + 16, 448, name, { weight: 600 });
        pen.text(x + 16, 468, why, { size: 13, color: 'soft' });
      });
    },
  },

  proof: {
    title:
      'How Safer is checked. XOXNO publishes a health factor, and ours has to equal it in all 18 decimals. Blend publishes none, so we predict the most that somebody can borrow: the pool has to allow that amount and refuse one unit more.',
    size: [960, 430],
    draw: (pen) => {
      pen.area([24, 24], [444, 382], 'XOXNO says how healthy a loan is');
      pen.box([48, 76], [180, 88], 'Safer', ['works it out from the', 'amounts and prices'], {
        solid: true,
      });
      pen.box([264, 76], [180, 88], 'The contract', ['answers from its own', 'arithmetic']);
      pen.arrow([
        [138, 166],
        [138, 214],
      ]);
      pen.arrow([
        [354, 166],
        [354, 214],
      ]);
      pen.rect([48, 216], [396, 84], { stroke: 'edge' });
      pen.text(246, 250, 'Equal in all 18 decimals?', { weight: 600, anchor: 'middle' });
      pen.text(246, 276, 'One digit off is a failure', {
        size: 13,
        color: 'soft',
        anchor: 'middle',
      });
      pen.text(246, 350, '25 of 25', { size: 26, weight: 600, anchor: 'middle', mono: true });
      pen.text(246, 376, 'loans on mainnet', { size: 13, color: 'soft', anchor: 'middle' });

      pen.area([492, 24], [444, 382], 'Blend does not, so we ask it twice');
      pen.box(
        [516, 76],
        [396, 88],
        'Safer predicts the most this loan can take',
        ['for one borrower on mainnet:', '576.7177818 USDC'],
        { solid: true },
      );
      pen.arrow([
        [606, 166],
        [606, 214],
      ]);
      pen.arrow([
        [822, 166],
        [822, 214],
      ]);
      pen.box([516, 216], [180, 84], '576.7177818', ['The pool allows it']);
      pen.rect([732, 216], [180, 84], { stroke: 'signal' });
      pen.text(748, 254, '576.7177819', { weight: 600 });
      pen.text(748, 274, 'The pool refuses it', { size: 13, color: 'signal' });
      pen.text(714, 350, '12 of 12', { size: 26, weight: 600, anchor: 'middle', mono: true });
      pen.text(714, 376, 'loans on mainnet', { size: 13, color: 'soft', anchor: 'middle' });
    },
  },

  packages: {
    title:
      'One package between the protocols and whoever builds. On top, a wallet, a lending page or a bot of somebody else, and the web app and the command of Safer. All of them use the package called @akkuea/safer: it reads loans, says how far they are from liquidation, and signs and watches safety nets. Under it are the contracts of XOXNO and Blend, which nobody had to change.',
    size: [960, 452],
    draw: (pen) => {
      const wide: readonly [number, number] = [160, 60];
      pen.area([24, 24], [544, 118], 'Yours');
      pen.box([44, 64], wide, 'A wallet', ['says it, and signs']);
      pen.box([216, 64], wide, 'A lending page', ['offers a safety net']);
      pen.box([388, 64], wide, 'A bot', ['warns, and sends']);
      pen.area([584, 24], [352, 118], 'Ours');
      pen.box([600, 64], wide, 'The web app', ['in two languages']);
      pen.box([772, 64], [148, 60], 'A command', ['watches a net']);
      for (const x of [296, 760]) {
        pen.arrow([
          [x, 142],
          [x, 184],
        ]);
      }
      pen.rect([24, 186], [912, 124], { fill: 'ink', stroke: 'ink', radius: 12 });
      pen.text(44, 218, '@akkuea/safer', { weight: 600, color: 'ground', mono: true });
      pen.text(916, 218, 'Holds no key, no money and no list of people', {
        size: 13,
        color: 'line',
        anchor: 'end',
      });
      const parts = [
        ['Reads loans', 'every value at one ledger'],
        ['Does the math', 'as the contract does it'],
        ['Makes safety nets', 'signed by any wallet'],
        ['Sends them', 'when health falls'],
      ] as const;
      parts.forEach(([name, what], index) => {
        const x = 44 + index * 222;
        pen.text(x, 262, name, { weight: 600, color: 'ground' });
        pen.text(x, 284, what, { size: 13, color: 'line' });
      });
      for (const x of [252, 708]) {
        pen.arrow([
          [x, 310],
          [x, 352],
        ]);
      }
      pen.box([24, 354], [448, 74], 'XOXNO Lending', ['its own contracts, as they are']);
      pen.box([488, 354], [448, 74], 'Blend v2.1', ['its own contracts, as they are']);
    },
  },
  rescue: {
    title:
      'Two rescues that happened on testnet. On the left, two equal loans fall from a health of 1.30 to 1.045. The one with a safety net goes back up to 1.39, and the other stays down. On the right, interest brings a loan below 1 and somebody opens its liquidation. A second signature in its safety net repays, calls that off, and health goes up to 1.15.',
    size: [960, 430],
    draw: (pen) => {
      const area = (x: number, title: string) => {
        pen.rect([x, 24], [444, 382], { fill: 'panel', stroke: 'line', radius: 12 });
        pen.text(x + 20, 54, title, { weight: 600 });
      };
      /** Where a health goes on the page, when 1 is at the bottom. */
      const at = (health: number, scale: number) => 336 - (health - 1) * scale;
      const path = (
        points: readonly (readonly [number, number])[],
        color: Color,
        width: number,
        dashed = false,
      ) => {
        points.slice(1).forEach((to, index) => {
          pen.line(points[index] ?? to, to, color, width, dashed);
        });
      };

      area(24, 'Two equal loans fall, and one has a safety net');
      const left = (health: number) => at(health, 540);
      pen.line([44, left(1)], [448, left(1)], 'signal', 2);
      pen.text(44, left(1) + 22, 'Below 1, liquidation can start', { size: 13, color: 'signal' });
      pen.line([44, left(1.2)], [448, left(1.2)], 'edge', 1.5, true);
      pen.text(44, left(1.2) - 8, 'The limit: 1.20', { size: 13, color: 'soft' });
      path(
        [
          [232, left(1.045)],
          [340, left(1.045)],
        ],
        'edge',
        3,
        true,
      );
      path(
        [
          [44, left(1.3)],
          [160, left(1.3)],
          [232, left(1.045)],
          [264, left(1.045)],
          [300, left(1.393)],
          [340, left(1.393)],
        ],
        'ink',
        3,
      );
      pen.text(44, left(1.3) - 10, '1.30', { weight: 600, mono: true });
      pen.text(350, left(1.393) + 1, '1.39', { weight: 600, mono: true });
      pen.text(350, left(1.393) + 20, 'with a net', { size: 13, color: 'soft' });
      pen.text(350, left(1.045) - 6, '1.045', { weight: 600, mono: true });
      pen.text(350, left(1.045) + 12, 'without one', { size: 13, color: 'soft' });

      area(492, 'A liquidation that has begun, on Blend');
      const right = (health: number) => at(health, 1200);
      pen.line([512, right(1)], [916, right(1)], 'signal', 2);
      pen.text(512, right(1) + 44, 'Interest brings it to 0.999999, and', {
        size: 13,
        color: 'signal',
      });
      pen.text(512, right(1) + 62, 'somebody opens its liquidation', { size: 13, color: 'signal' });
      path(
        [
          [512, right(1.03)],
          [700, right(0.99)],
          [740, right(0.99)],
          [776, right(1.154)],
          [830, right(1.154)],
        ],
        'ink',
        3,
      );
      pen.text(840, right(1.154) + 5, '1.15', { weight: 600, mono: true });
      pen.text(512, right(1.154) - 2, 'A second signature,', { size: 13, color: 'soft' });
      pen.text(512, right(1.154) + 16, 'made before, repays', { size: 13, color: 'soft' });
      pen.text(512, right(1.154) + 34, 'and calls it off', { size: 13, color: 'soft' });
      pen.arrow(
        [
          [650, right(1.154) + 8],
          [752, right(1.08)],
        ],
        { color: 'edge' },
      );
    },
  },
} as const satisfies Record<string, Diagram>;

/** Every file by its name, for each theme. */
export function render(): Map<string, string> {
  const files = new Map<string, string>();
  for (const [name, { title, size, draw }] of Object.entries<Diagram>(diagrams)) {
    for (const [theme, colors] of Object.entries(themes)) {
      const pen = createPen(colors);
      draw(pen);
      files.set(`${name}-${theme}.svg`, pen.finish(...size, title));
    }
  }
  return files;
}
