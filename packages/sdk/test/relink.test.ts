import { expect, test } from 'bun:test';
import { relink } from '../relink.ts';

test('turns the names of this repository into paths', () => {
  const code = [
    "import { WAD } from '@akkuea/safer-core';",
    "export type { Curve } from '@akkuea/safer-xoxno/liquidation';",
    "import { Account } from '@stellar/stellar-sdk';",
    "import type { Loan } from './loans.ts';",
  ].join('\n');
  expect(relink(code, 'sdk/risk.js').split('\n')).toEqual([
    "import { WAD } from '../core/index.js';",
    "export type { Curve } from '../xoxno/liquidation.js';",
    "import { Account } from '@stellar/stellar-sdk';",
    "import type { Loan } from './loans.js';",
  ]);
  expect(relink("import x from '@akkuea/safer-core'", 'core/fixed.js')).toContain("'./index.js'");
  expect(relink("import x from '@akkuea/safer'", 'cli/main.js')).toContain("'../sdk/index.js'");
});

test('says so when something would be missing', () => {
  expect(() => relink("import x from '@akkuea/safer-web'", 'sdk/index.js')).toThrow('has no place');
});
