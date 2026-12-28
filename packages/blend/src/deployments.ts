/**
 * Pools of Blend v2.1. It runs the contracts of v2 with a new backstop, and nobody can borrow from
 * the main pools of v2 any more, so those are left out. The backstop of each network lists its pools
 * as `reward_zone`.
 */
export const pools = {
  testnet: ['CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q'],
  mainnet: ['CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO'],
} as const;

/** What Blend calls them. */
export const poolNames: Readonly<Record<string, string>> = {
  CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q: 'Testnet v2.1',
  CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO: 'Fixed v2.1',
};

/** The insurance of v2.1, from docs.blend.capital and from the settings of Blend's own app. */
export const backstops = {
  testnet: 'CBGSFY6NR5TSCQJH5EGVMCFTHLZBCAO7YPIW426WSD46V3TESPA3U6DI',
  mainnet: 'CCS4AZ5ORM6VLLPJTJUFRNXWBMHOO3L5WHHRPL2ZMILE35ZDMQFHOQMJ',
} as const;
