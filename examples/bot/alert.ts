/**
 * Tells somebody when one of their loans on mainnet gets close. It only reads.
 *
 *   node alert.ts <address or XOXNO account number> [percent]
 */
import { createSafer, formatWad, parseWad, repaymentFor, riskOf } from '@akkuea/safer';

const [who = '', percent = '10'] = process.argv.slice(2);
const near = parseWad(percent) / 100n;

const safer = createSafer();
const loans = /^\d+$/.test(who)
  ? [await safer.xoxnoLoan(BigInt(who))]
  : (await safer.loansOf(who)).loans;

for (const loan of loans) {
  if (loan?.status !== 'valued') continue;
  const { health, liquidatable, moves } = riskOf(loan);
  if (health === null) continue;
  console.log(`${loan.id}: health ${formatWad(health, 4)}`);

  if (liquidatable) {
    console.log('  It can be liquidated right now');
    continue;
  }

  const [first] = moves;
  // No single price can end this one, unless it falls to nothing or more than triples.
  if (!first) continue;
  const share = formatWad(first.distance * 100n, 1);
  console.log(`  Liquidation can start when ${first.name} ${first.direction} ${share}%`);

  if (first.distance < near) {
    const fix = repaymentFor(loan, parseWad('1.5'));
    // Send it wherever people read it: a push message, a chat, an email.
    if (fix) console.log(`  Repay ${formatWad(fix.amount, 2)} ${fix.name} to bring health to 1.50`);
  }
}
