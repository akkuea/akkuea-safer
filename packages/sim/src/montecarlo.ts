import { generatePath, type PathSpec } from './paths.js';
import { simulate, type SimConfig, type SimResult } from './simulate.js';

export interface Summary {
  paths: number;
  liquidationRate: number;
  /** Fraction of paths with at least one keeper action. */
  actionRate: number;
  meanRepaidUsd: number;
  /** Fraction of paths where a limit (cap or reserve) stopped the keeper at least once. */
  limitHitRate: number;
}

function summarize(rs: SimResult[]): Summary {
  const n = rs.length;
  const frac = (f: (r: SimResult) => boolean) => rs.filter(f).length / n;
  return {
    paths: n,
    liquidationRate: frac((r) => r.liquidated),
    actionRate: frac((r) => r.actions > 0),
    meanRepaidUsd: rs.reduce((s, r) => s + r.repaidUsd, 0) / n,
    limitHitRate: frac((r) => r.limitHit),
  };
}

export interface Comparison {
  unprotected: Summary;
  protected: Summary;
  /** Share of the unprotected liquidations that the keeper avoided. NaN when there were none. */
  avoidedShare: number;
}

/** Same price paths, with and without the keeper. Paths are seeded, so the result is reproducible. */
export function compare(cfg: SimConfig, spec: PathSpec, paths: number, seed: number): Comparison {
  if (!cfg.keeper) throw new Error('compare needs a keeper configuration');
  const bare: SimConfig = { ...cfg };
  delete bare.keeper;
  const a: SimResult[] = [];
  const b: SimResult[] = [];
  for (let i = 0; i < paths; i++) {
    const path = generatePath(spec, seed + i);
    a.push(simulate(bare, path));
    b.push(simulate(cfg, path));
  }
  const u = summarize(a);
  const p = summarize(b);
  return {
    unprotected: u,
    protected: p,
    avoidedShare:
      u.liquidationRate === 0 ? NaN : (u.liquidationRate - p.liquidationRate) / u.liquidationRate,
  };
}
