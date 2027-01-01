/** Controllers listed in XOXNO/rs-lending-xlm, configs/networks.json. */
export const controllers = {
  testnet: 'CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3',
  mainnet: 'CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX',
} as const;

/** What holds the money of every market, from the same list. */
export const vaults = {
  testnet: 'CBSGF6QOQAMPFBEVSYPEQHSZRIHJ6RCGUPCRDMUX36DEKRWFAO2PZB5A',
  mainnet: 'CBXRNDQMAJFG4VUKMKFEMFS75UUXE2SPSNV4LEEFCSNBCN66PYRWBKXO',
} as const;

/** The token of each account, from the same list. Whoever holds the token owns the account. */
export const positionTokens = {
  testnet: 'CDVN5JU675MEDPVRPCYC45AHFC275UH57WEU5OTFE4WFGZBNN7HTLPSY',
  mainnet: 'CAWCSG77AY2W24QZ6ZXLHZU4UXEFHZBM6EI4A4IF7JB5CTY4XND3TI6C',
} as const;
