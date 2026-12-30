/**
 * All of a safety net, on testnet: a loan opens, its owner signs a repayment, health falls, and a watcher
 * with no key of theirs sends it. It takes about a minute and free test money.
 *
 *   node rescue.ts [xoxno|blend]
 */
import { createNets, createSafer, formatWad, parseWad, riskOf, shareOf } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';

const protocol = process.argv[2] === 'blend' ? 'blend' : 'xoxno';
const say = (health: bigint | null) => (health === null ? 'none' : formatWad(health, 4));

// Somebody with a loan. In an app, this is the wallet that they connected.
const wallet = practiceWallet();
const practice = createPractice();
const opened = await practice.open(wallet, protocol);

const safer = createSafer({ network: 'testnet' });
const { loans } = await safer.loansOf(wallet.address);
const loan = loans.find(({ source }) => source.protocol === protocol);
if (loan?.status !== 'valued') throw new Error('the loan did not open');
const [debt] = loan.position.debt;
if (!debt) throw new Error('nothing is owed');
console.log(`Health is ${say(riskOf(loan).health)}`);

// They sign a repayment of a quarter of the debt, for when health falls below 1.20.
const nets = createNets();
const net = await nets.sign(wallet, {
  loan,
  market: debt.market,
  amount: shareOf(debt.amount, 25),
  limit: parseWad('1.20'),
});

// From here on, the text of the net is all that anybody needs.
console.log(`It fell: ${await practice.fall(wallet, opened)}`);
for await (const look of nets.watch(net, { every: 5_000 })) {
  if (look.state === 'sent') {
    console.log(`Repaid at ${say(look.health)}, and now it is ${say(look.after)}: ${look.hash}`);
  }
}

// So that the test markets can lend to whoever comes next.
await practice.giveBack(wallet, opened);
