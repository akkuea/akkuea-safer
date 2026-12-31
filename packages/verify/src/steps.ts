#!/usr/bin/env bun
/**
 * Two safety nets for one loan on testnet, as somebody with the package would sign them: a small repayment
 * first, and a larger one if health is still low after it. The command watches both.
 *
 *   bun run verify:steps [xoxno|blend]
 */
import { fileURLToPath } from 'node:url';
import { createNets, createSafer, formatWad, parseWad, riskOf, stepsFor } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';

const protocol = process.argv[2] === 'blend' ? 'blend' : 'xoxno';
const wallet = practiceWallet();
const practice = createPractice();
const opened = await practice.open(wallet, protocol);
try {
  const read = async () => {
    const { loans } = await createSafer({ network: 'testnet' }).loansOf(wallet.address);
    const loan = loans.find(({ source }) => source.protocol === protocol);
    if (loan?.status !== 'valued') throw new Error('there is no loan');
    return loan;
  };
  const loan = await read();
  // Practice takes health from 1.30 to 1.10 or less. The first step is too small for that, on purpose.
  const steps = stepsFor(loan, [
    { limit: parseWad('1.2'), goal: parseWad('1.25') },
    { limit: parseWad('1.17'), goal: parseWad('1.4') },
  ]);
  const nets: string[] = [];
  for (const step of steps) {
    const { limit, goal, amount, name } = step;
    const [below, back] = [formatWad(limit), formatWad(goal)];
    console.log(`Below ${below}, ${formatWad(amount)} ${name} to go back to ${back}`);
    nets.push(await createNets().sign(wallet, { loan, ...step }));
  }
  console.log(`It fell: ${await practice.fall(wallet, opened)}`);

  const command = fileURLToPath(new URL('../../cli/src/main.ts', import.meta.url));
  const { exitCode, stdout } = Bun.spawnSync(['bun', command, 'watch', ...nets, '--every', '5'], {
    stderr: 'inherit',
    timeout: 120_000,
  });
  const said = stdout.toString();
  console.log(said.trimEnd());
  const paid = said.match(/^Repaid/gm)?.length;
  if (exitCode !== 0 || paid !== 2) throw new Error('it did not pay in two steps');
  const { health } = riskOf(await read());
  console.log(`PASS  Two steps on ${protocol}, and health is ${formatWad(health ?? 0n, 4)}`);
} finally {
  await practice.giveBack(wallet, opened);
}
