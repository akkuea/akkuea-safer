#!/usr/bin/env bun
/**
 * Can a loan on XOXNO be repaid with its own collateral, on testnet? Asks XOXNO's public quotes for a route
 * from the collateral to the debt, has the owner of a practice loan sign XOXNO's own
 * `repay_debt_with_collateral`, and says what that did. An experiment: nothing else in Safer uses it.
 *
 *   bun run verify:collateral
 */
import { createSafer, formatWad, riskOf } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';
import { createTestnet } from '@akkuea/safer-actions';
import { encode, networks } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { xdr } from '@stellar/stellar-sdk';

const QUOTES = 'https://testnet-stellar-swap.xoxno.com/api/v1/quote';
/** 60 of the 400 XLM of a practice loan. */
const SOLD = 60n * 10n ** 7n;

const wallet = practiceWallet();
const practice = createPractice();
const testnet = createTestnet();
const opened = await practice.open(wallet, 'xoxno');
try {
  if (opened.protocol !== 'xoxno') throw new Error('it is not on XOXNO');
  const read = async () => {
    const { loans } = await createSafer({ network: 'testnet' }).loansOf(wallet.address);
    const [loan] = loans;
    if (loan?.status !== 'valued') throw new Error('there is no loan');
    const [collateral] = loan.position.collateral;
    const [debt] = loan.position.debt;
    if (!collateral || !debt) throw new Error('it holds or owes nothing');
    return { collateral, debt, health: riskOf(loan).health ?? 0n };
  };
  const before = await read();
  const part = (market: string) => {
    const [, hub = '', asset = ''] = /^hub(\d+):(C\w+)$/.exec(market) ?? [];
    return {
      asset,
      key: encode.struct({ hub_id: encode.u32(Number(hub)), asset: encode.address(asset) }),
    };
  };
  const [from, to] = [part(before.collateral.market), part(before.debt.market)];

  const question = new URLSearchParams({
    from: from.asset,
    to: to.asset,
    amount_in: SOLD.toString(),
    slippage: '0.02',
    max_hops: '2',
    max_splits: '1',
  });
  const answer = await fetch(`${QUOTES}?${question.toString()}`);
  const said = await answer.text();
  if (!answer.ok) throw new Error(`no route: ${answer.status} ${said.slice(0, 300)}`);
  const quote = JSON.parse(said) as Record<string, unknown>;
  const { routeXdr, amountOut, amountOutMin } = quote;
  if (typeof routeXdr !== 'string')
    throw new Error(`the quote has no route: ${said.slice(0, 900)}`);
  console.log(
    `60 XLM for ${String(amountOut)} units of the debt, at least ${String(amountOutMin)}`,
  );

  const { xdr: unsigned } = await testnet.prepare(wallet.address, {
    contract: controllers.testnet,
    method: 'repay_debt_with_collateral',
    args: [
      encode.address(wallet.address),
      encode.u64(BigInt(opened.account)),
      from.key,
      encode.i128(SOLD),
      to.key,
      xdr.ScVal.scvBytes(Buffer.from(routeXdr, 'base64')),
      xdr.ScVal.scvBool(false),
    ],
  });
  const signed = await wallet.signTransaction(unsigned, {
    address: wallet.address,
    networkPassphrase: networks.testnet.passphrase,
  });
  console.log(`Sent: ${(await testnet.submit(signed.signedTxXdr)).hash}`);

  const after = await read();
  const sold = before.collateral.value - after.collateral.value;
  const repaid = before.debt.value - after.debt.value;
  console.log(`Collateral fell by $${formatWad(sold, 4)} and debt by $${formatWad(repaid, 4)}`);
  console.log(
    `PASS  Health went from ${formatWad(before.health, 4)} to ${formatWad(after.health, 4)}`,
  );
} finally {
  await practice.giveBack(wallet, opened);
}
