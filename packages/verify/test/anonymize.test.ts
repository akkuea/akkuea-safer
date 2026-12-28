import { expect, test } from 'bun:test';
import { decode, encode, recorder, replay, snapshot } from '@akkuea/safer-soroban';
import { frozenNetwork } from '@akkuea/safer-soroban/testing';
import { anonymize, NO_ACCOUNT, NOBODY } from '../src/anonymize.ts';

const CONTRACT = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const HOLDER = 'CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q';

test.each([
  ['an address', HOLDER, encode.address(HOLDER), encode.address(NOBODY)],
  ['an account number', 7n, encode.u64(7n), encode.u64(NO_ACCOUNT)],
])('replaces %s, and the recording still replays', async (_, holder, before, after) => {
  const call = { contract: CONTRACT, method: 'balance' };
  const tape = recorder(
    frozenNetwork({ sequence: 1, closedAt: 5 }, { [`${CONTRACT} balance`]: encode.u32(3) }),
  );
  await snapshot(tape, (view) => view({ ...call, args: [before, encode.u32(1)] }, decode.u32));

  const recording = anonymize(tape.recording(), holder);
  expect(JSON.stringify(recording)).not.toContain(before.toXdr('base64'));
  const { value } = await snapshot(replay(recording), (view) =>
    view({ ...call, args: [after, encode.u32(1)] }, decode.u32),
  );
  expect(value).toBe(3);
});
