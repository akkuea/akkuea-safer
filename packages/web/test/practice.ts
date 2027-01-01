import type { Desk } from '../src/server/desk.ts';
import type { Reader } from '@akkuea/safer';
import { exampleLookup } from '../src/client/example.ts';
import type { Ask, NetLook } from '../src/shared/testnet.ts';

const seconds = () => Math.floor(Date.now() / 1000);
const HASH = 'a'.repeat(64);

/** What a page asks to look at, in every state that a safety net can have. */
export const nets: Readonly<Record<NetLook['state'], NetLook>> = (() => {
  const look: NetLook = {
    state: 'waiting',
    health: 1_300200000000000000n,
    limit: 1_200000000000000000n,
    stopsAuction: false,
    orElse: [],
    holdsLess: false,
    from: 'wallet',
    canFall: true,
    owner: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
    protocol: 'xoxno',
    loan: 'xoxno-127',
    asset: 'USDC',
    market: 'hub1:USDC',
    amount: 312_450000000000000000n,
    secondsLeft: 7 * 86_400,
  };
  const over = { ...look, secondsLeft: 0 };
  return {
    waiting: look,
    sent: {
      ...look,
      state: 'sent',
      health: 1_100100000000000000n,
      after: 1_269300000000000000n,
      calledOff: false,
      hash: HASH,
    },
    used: { ...look, state: 'used', health: null },
    expired: { ...over, state: 'expired' },
    short: { ...look, state: 'short' },
    auction: { ...look, state: 'auction', protocol: 'blend' },
    forged: { ...look, state: 'forged' },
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
  let falls = 0;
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
        return [{ ...toSign, entry: 'AAAA', expires: 1 }];
      case 'seal':
        falls = 0;
        cancelled = false;
        // The second step of a net that pays below 1.20.
        if (ask.limit === 1_100000000000000000n) return { net: 'second' };
        return { net: ask.limit > 1_300000000000000000n ? 'sent' : 'waiting' };
      case 'settle':
        return toSign;
      case 'fall':
        falls += 1;
        return toSign;
      case 'cancel':
        return { ...toSign, entry: 'AAAA', expires: 1 };
      case 'drop':
        cancelled = true;
        return { hash: HASH };
      case 'send':
        return { hash: HASH };
      case 'misuse': {
        const said = 'HostError: Error(Auth, InvalidAction)';
        return [
          { what: 'as signed', said: null },
          { what: 'steal', said },
          { what: 'take out', said },
          { what: 'pay more', said },
        ] as const;
      }
      case 'look':
        if (ask.net === 'second') {
          const seen = nets[falls > 1 ? 'sent' : 'waiting'];
          return { ...seen, limit: 1_100000000000000000n, ...(owner && { owner }) };
        }
        return {
          ...(ask.net !== 'waiting' || !(cancelled || falls > 0)
            ? nets[ask.net as NetLook['state']]
            : nets[cancelled ? 'used' : 'sent']),
          ...(owner && { owner }),
        };
    }
  };
  return { read, act };
}
