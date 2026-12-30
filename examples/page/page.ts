/**
 * What a lending page or a wallet would add. The browser asks the network by itself, and the wallet of the
 * person signs. Here a practice wallet stands in for it, on testnet.
 *
 * With Stellar Wallets Kit, `wallet` would be:
 *
 *   const { address } = await StellarWalletsKit.authModal();
 *   const wallet = { address, signAuthEntry: StellarWalletsKit.signAuthEntry };
 */
import { createNets, createSafer, formatWad, parseWad, riskOf, shareOf } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';

const show = (id: string, text: string) => {
  const place = document.getElementById(id);
  if (place) place.textContent = text;
};

const wallet = practiceWallet();
await createPractice().open(wallet, 'xoxno');

const { loans } = await createSafer({ network: 'testnet' }).loansOf(wallet.address);
const [loan] = loans;
if (loan?.status !== 'valued') throw new Error('there is no loan');
const [debt] = loan.position.debt;
const { health, moves } = riskOf(loan);
const [first] = moves;
if (!debt || health === null || !first) throw new Error('nothing is owed');
const room = formatWad(first.distance * 100n, 1);
show(
  'health',
  `Health ${formatWad(health, 4)}. Liquidation can start when ${first.name} ${first.direction} ${room}%.`,
);

const button = document.querySelector('button');
if (button) {
  button.disabled = false;
  button.onclick = async () => {
    button.disabled = true;
    const net = await createNets().sign(wallet, {
      loan,
      market: debt.market,
      amount: shareOf(debt.amount, 25),
      limit: parseWad('1.20'),
    });
    // Whoever has this line can watch the loan: `npx @akkuea/safer watch <net>`.
    show('net', net);
  };
}
