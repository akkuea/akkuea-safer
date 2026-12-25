import { healthFactor, type LendingAccount } from '@akkuea/safer-core';

export interface Candidate {
  readonly account: LendingAccount;
  /** Where it comes from, when the protocol has several places: a pool, or a group of assets. */
  readonly group: string;
}

/**
 * Picks the positions most likely to prove us wrong. Half are the closest to liquidation. The rest
 * are those that add most of what is not yet in the sample: a market, a group, a number of assets.
 */
export function choose<T extends Candidate>(candidates: readonly T[], size: number): T[] {
  const byHealth = candidates
    .map((candidate) => ({ candidate, health: healthFactor(candidate.account.position) }))
    .filter((entry): entry is { candidate: T; health: bigint } => entry.health !== null)
    .sort((a, b) => (a.health < b.health ? -1 : a.health > b.health ? 1 : 0))
    .map(({ candidate }) => candidate);

  const chosen = byHealth.slice(0, Math.ceil(size / 2));
  const rest = new Set(byHealth.slice(chosen.length));
  const seen = new Set(chosen.flatMap(traits));
  while (chosen.length < size && rest.size > 0) {
    let best: T | undefined;
    let most = -1;
    for (const candidate of rest) {
      const added = traits(candidate).filter((trait) => !seen.has(trait)).length;
      if (added > most) [best, most] = [candidate, added];
    }
    if (!best) break;
    chosen.push(best);
    rest.delete(best);
    for (const trait of traits(best)) seen.add(trait);
  }
  return chosen;
}

function traits({ account: { position }, group }: Candidate): string[] {
  const { collateral, debt } = position;
  return [
    `group ${group}`,
    `${collateral.length} collateral`,
    `${debt.length} debt`,
    ...collateral.map(({ market }) => `holds ${market}`),
    ...debt.map(({ market }) => `owes ${market}`),
  ];
}
