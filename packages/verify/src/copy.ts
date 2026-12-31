#!/usr/bin/env bun
/**
 * A practice loan that copies the health of another one, on testnet: near the limit, then far from it, then
 * near again, in the same loan.
 *
 *   bun run verify:copy [xoxno|blend]
 */
import { createSafer, formatWad, parseWad, riskOf } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';

const protocol = process.argv[2] === 'blend' ? 'blend' : 'xoxno';
const wallet = practiceWallet();
const practice = createPractice();
let opened;
try {
  for (const like of ['1.15', '10', '1.42']) {
    opened = await practice.open(wallet, protocol, { health: parseWad(like) });
    const { loans } = await createSafer({ network: 'testnet' }).loansOf(wallet.address);
    const [loan] = loans;
    if (loans.length !== 1 || loan?.status !== 'valued') throw new Error('there is not one loan');
    const health = riskOf(loan).health ?? 0n;
    const off = health - parseWad(like);
    if ((off < 0n ? -off : off) * 50n > health) throw new Error(`health is ${formatWad(health)}`);
    console.log(`PASS  A copy of ${like} on ${protocol} has a health of ${formatWad(health, 4)}`);
  }
} finally {
  if (opened) await practice.giveBack(wallet, opened);
}
