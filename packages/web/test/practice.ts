import type { Desk } from '../src/server/desk.ts';
import type { Reader } from '../src/server/reader.ts';
import { exampleLookup } from '../src/client/example.ts';
import type { Ask, NetLook } from '../src/shared/testnet.ts';

const seconds = () => Math.floor(Date.now() / 1000);
const HASH = 'a'.repeat(64);

/** What a page asks to look at, in every state that a safety net can have. */
export const nets: Readonly<Record<NetLook['state'], NetLook>> = (() => {
  const look: NetLook = {
    state: 'waiting',
    health: 1_150200000000000000n,
    limit: 1_100000000000000000n,
    owner: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
    protocol: 'xoxno',
    loan: 'xoxno-127',
    asset: 'USDC',
    amount: 312_450000000000000000n,
    secondsLeft: 7 * 86_400,
  };
  const over = { ...look, secondsLeft: 0 };
  return {
    waiting: look,
    sent: {
      ...look,
      state: 'sent',
      limit: 1_250000000000000000n,
      after: 1_597300000000000000n,
      hash: HASH,
    },
    used: { ...look, state: 'used', health: null },
    expired: { ...over, state: 'expired' },
    short: { ...look, state: 'short' },
    refused: { ...look, state: 'refused' },
  };
})();

/**
 * A testnet where every signature is right and nothing takes long. Whoever opens a practice loan gets the
 * same one, and a safety net named after a state is in that state.
 */
export function practiceNetwork(): { readonly read: Reader; readonly act: Desk } {
  const steps = new Map<string, number>();
  let cancelled = false;
  /** Whoever signed a net here. */
  let owner = '';
  const toSign = { xdr: 'AAAA', payload: 'AAAA' };

  const read: Reader = (query) => {
    const [, loan] = exampleLookup(seconds()).loans;
    if (!loan) throw new Error('the example has a second loan');
    const account = query.kind === 'account' ? query.account : '127';
    return Promise.resolve({
      network: 'testnet',
      loans: [{ ...loan, id: `xoxno-${account}`, source: { protocol: 'xoxno', account } }],
      leftOut: 0,
    });
  };

  const act = async (asked: unknown) => {
    const ask = asked as Ask;
    await new Promise((resolve) => setTimeout(resolve, 50));
    switch (ask.do) {
      case 'practice': {
        const at = steps.get(ask.owner) ?? 0;
        steps.set(ask.owner, at + 1);
        const step = (['fund', 'trust', 'supply', 'borrow'] as const)[at];
        if (step === undefined) return { step: 'done', loan: 'xoxno-127' } as const;
        return step === 'fund' ? { step } : { step, toSign };
      }
      case 'pay':
        return toSign;
      case 'net':
        owner = ask.owner;
        return { ...toSign, entry: 'AAAA', expires: 1 };
      case 'seal':
        return { net: ask.limit > 1_200000000000000000n ? 'sent' : 'waiting' };
      case 'cancel':
        return { ...toSign, entry: 'AAAA', expires: 1 };
      case 'drop':
        cancelled = true;
        return { hash: HASH };
      case 'send':
        return { hash: HASH };
      case 'look':
        return cancelled && ask.net === 'waiting'
          ? nets.used
          : { ...nets[ask.net as NetLook['state']], ...(owner && { owner }) };
    }
  };
  return { read, act };
}
