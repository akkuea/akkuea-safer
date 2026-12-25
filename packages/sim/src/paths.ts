import { makeRng, normal } from './rng.js';

export interface PathSpec {
  /** Starting price. */
  s0: number;
  /** Annualized volatility, for example 0.8 for 80%. This is an assumption, not a measurement. */
  annualVol: number;
  /** Step length in seconds. */
  dtSec: number;
  /** Number of steps. */
  steps: number;
  /** Optional crash: a drop of `dropFraction` spread over `overSteps` steps, starting at a random step. */
  crash?: { dropFraction: number; overSteps: number };
}

const YEAR_SEC = 365 * 24 * 3600;

/** Geometric Brownian motion with zero drift, plus an optional crash. Returns steps + 1 prices. */
export function generatePath(spec: PathSpec, seed: number): number[] {
  const rng = makeRng(seed);
  const sigmaStep = spec.annualVol * Math.sqrt(spec.dtSec / YEAR_SEC);
  const out = new Array<number>(spec.steps + 1);
  out[0] = spec.s0;
  let crashStart = -1;
  if (spec.crash) {
    const room = Math.max(1, spec.steps - spec.crash.overSteps);
    crashStart = Math.floor(rng() * room);
  }
  for (let i = 1; i <= spec.steps; i++) {
    const prev = out[i - 1] as number;
    let r = -0.5 * sigmaStep * sigmaStep + sigmaStep * normal(rng);
    if (spec.crash && i > crashStart && i <= crashStart + spec.crash.overSteps) {
      r += Math.log(1 - spec.crash.dropFraction) / spec.crash.overSteps;
    }
    out[i] = prev * Math.exp(r);
  }
  return out;
}
