import type { Level } from './risk.ts';

export type Language = 'en' | 'es';

/** `3 min` or `2 h 5 min`, for a number of seconds. The same in both languages. */
export const span = (seconds: number) => {
  if (seconds < 60) return `${Math.max(0, Math.floor(seconds))} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
};

const en = {
  ago: (seconds: number) => `${span(seconds)} ago`,

  nav: {
    lookUp: 'Look up',
    overview: 'Overview',
    scenario: 'Scenario',
    method: 'Method',
    loans: 'Loans',
    sections: 'Sections',
    skip: 'Skip to the content',
    language: 'Español',
    languageShort: 'ES',
    languageLabel: 'Cambiar a español',
    light: 'Use the light theme',
    dark: 'Use the dark theme',
    readAgain: 'Read again',
    readOnly: (network: string) => `Stellar ${network}. Read only.`,
  },

  level: {
    open: 'Can be liquidated now',
    edge: 'Very close to liquidation',
    close: 'Close to liquidation',
    room: 'Some room for now',
    unsure: 'Not certain',
    none: 'No debt',
  } satisfies Record<Level, string>,
  unpriced: 'No price',

  moves: {
    can: (asset: string, falls: boolean, share: string) =>
      `${asset} can ${falls ? 'fall' : 'rise'} ${share}`,
    room: (asset: string, falls: boolean) => `${asset} can ${falls ? 'fall' : 'rise'}`,
    happens: (asset: string, falls: boolean) => `${asset} ${falls ? 'falls' : 'rises'}`,
    if: (asset: string, falls: boolean) => `If ${asset} ${falls ? 'falls' : 'rises'}`,
  },

  look: {
    label: 'Stellar address or XOXNO account number',
    button: 'Look up',
    invalid: 'Enter an address (starts with G or C, 56 characters) or an account number.',
  },

  home: {
    title: 'Know how far your loan is from liquidation',
    lead: 'If the price of your collateral falls too much, others can sell it to cover your debt. Safer shows how much it can still fall, and what to do before then.',
    noWallet: 'No wallet to connect, no key to give.',
    example: 'Open an example',
    fall: 'If the price falls',
    demo: 'An invented loan. Each layer is a 5% fall in price. Move it and the layers above slip away.',
    demoAlt: (room: string) => `An invented loan with ${room} of room above liquidation`,
    steps: 'From an address to a decision',
    lookUp: 'Paste an address. We find its loans on XOXNO and Blend v2.1.',
    test: 'Test',
    testText: 'Move one price or several, and see which loan falls first.',
    plan: 'Plan',
    planText: 'See what a repayment or a deposit gains you before you make it.',
    contracts: 'It reads the contracts, not a copy',
    contractsText:
      'Each protocol decides with its own prices and rules, so we read those, and show how old each price is.',
    compared: 'Compared with the contracts themselves',
    comparedMainnet: 'Mainnet loans that matched',
    comparedTestnet: 'Test network loans that matched',
    comparedOn: '25 and 28 December 2026',
    comparedText: 'A match on one day is evidence, not a guarantee. Protocols change their rules.',
    seeMethod: 'See the method',
    limits: 'What Safer will not do',
  },

  limits: [
    [
      'It cannot stop a liquidation',
      'It shows you how far it is and what moves it. Acting is up to you.',
    ],
    [
      'It does not watch while you are away',
      'It reads when you open it. Nothing warns you if a price falls at night.',
    ],
    [
      'It cannot see the future',
      'Every number is right for the prices the contracts use at that moment, and only then.',
    ],
  ],

  protocols: {
    health: 'Health',
    prices: 'Prices',
    lookUpBy: 'Look up by',
    newLoans: 'New loans',
    xoxno: {
      health: 'Published by its contract. We calculate it too and compare.',
      prices:
        'It averages two sources, Reflector and RedStone. We saw XLM trail the market by 11 to 15 minutes.',
      lookUpBy: 'Address or account number',
    },
    blend: {
      health: 'Not published. We calculate it with the same steps as its contract.',
      prices:
        'It refuses any price older than 24 hours, so a price can be hours old and still count.',
      newLoans: 'Open on 28 December 2026. If they are ever paused, the page of your loan says so.',
    },
  },

  method: {
    title: 'How we get every number',
    lead: 'The same arithmetic as the contracts, from data read in a single moment.',
    example: 'One example, start to finish',
    sources: 'Where the data comes from',
    rounding: 'How we round',
    roundingText:
      'Always against you: room is rounded down, and amounts to repay are rounded up. If the screen says 3.2%, you have at least that at the price shown.',
    privacy: 'What happens to your address',
    privacyText:
      'Your browser sends it to Safer, and Safer asks a Stellar server about it. We do not store it or write it to a log. It stays in the address bar, so that you can save the page, and in your browser history.',
  },

  example: {
    title: 'This is an example',
    text: 'These loans are invented. They belong to nobody, and their prices do not change.',
    name: (number: string) => `Example ${number}`,
    own: 'Example address',
  },

  source: {
    xoxno: (account: string) => `XOXNO #${account}`,
    blend: (pool: string) => `Blend ${pool}`,
  },

  freshness: {
    reading: 'Reading…',
    now: 'Read just now',
    read: (ago: string) => `Read ${ago}`,
    offline: (ago: string) => `Could not read again. This is from ${ago}`,
    staleTitle: (ago: string) => `These numbers are from ${ago}`,
    staleText: 'Prices move. Read again before you decide anything.',
    offlineTitle: 'We could not reach Stellar',
    offlineText: (ago: string) =>
      `These numbers are from ${ago} and may have changed. If you are worried, look in the protocol directly.`,
  },

  loading: {
    title: 'Reading the contracts',
    lead: 'Usually a few seconds. The numbers of a loan have to come from the same moment, so if Stellar moves on midway we start over.',
    slow: 'This is taking longer than usual. The Stellar server may be busy. We are still trying.',
  },

  failed: {
    unreachable: 'We cannot reach Stellar right now',
    unreachableText:
      'We do not know how your loans are. If you are worried, look in the protocol directly.',
    busy: 'Too many people are reading right now',
    busyText: 'We do not know how your loans are yet. Try again in a few seconds.',
    invalid: 'That is not a valid address',
    invalidText: 'One of its characters is wrong. Copy it again from your wallet.',
    again: 'Try again',
    protocols: 'Open the protocol',
  },

  nothing: {
    title: 'We found no loans there',
    lead: 'It can be one of three things:',
    reasons: [
      ['A typing mistake', 'Check the address or the number.'],
      ['A closed loan', 'XOXNO removes an account once it is empty.'],
      [
        'A loan on Blend v2',
        'We only read Blend v2.1, in its Fixed v2.1 pool. If your loan is on v2 or in another pool, check it on Blend: it may be at risk.',
      ],
    ],
    openBlend: 'Open Blend',
  },

  overview: {
    first: (loan: string) => `${loan} needs your attention first`,
    alone: (loan: string) => `${loan} is the only loan`,
    room: (move: string) => `${move} before its liquidation starts.`,
    openNow: 'Anyone can liquidate it now. Check in the protocol before you pay anything.',
    noTrigger: 'No single price on its own is close to starting a liquidation.',
    unsure: 'It uses an old price, so its real room can be smaller.',
    remedy: (amount: string, asset: string, room: string) =>
      `Repaying ${amount} ${asset} would raise that to ${room}.`,
    open: (loan: string) => `Open ${loan}`,
    test: 'Test a price fall',
    collateral: 'Collateral',
    debt: 'Debt',
    yours: 'Yours after debt',
    nearest: 'Nearest liquidation',
    inLoans: (count: number) => (count === 1 ? 'in 1 loan' : `in ${count} loans`),
    shareOf: (share: string) => `${share} of the collateral`,
    atPrices: 'at these prices',
    drawing: 'Your loans, to the same scale',
    drawingText:
      'Each layer is a 5% move in price. The line at the bottom is liquidation. Only the height counts.',
    separate: 'Each loan is liquidated on its own. One with room does not protect the others.',
    sideBySide: 'Loans side by side',
    columns: {
      loan: 'Loan',
      state: 'State',
      room: 'Room',
      price: 'Liquidation price',
      health: 'Health',
      debt: 'Debt',
    },
    onlyTitle: 'We only read Blend v2.1',
    onlyText:
      'A loan on Blend v2, or in any pool other than Fixed v2.1, does not appear here. If you have one, check it on Blend.',
    leftOut: (count: number) =>
      `This address has ${count} more XOXNO accounts that we did not read. Look them up by number.`,
    unpricedToo:
      'Some loans are left out of these sums, because the protocol has no price for them.',
  },

  triggers: {
    title: 'What would start a liquidation',
    text: 'Each price moving alone, the ones to watch first. What follows the dollar or the euro comes later, because it barely moves.',
    none: 'No single price on its own is close to starting one.',
  },

  loan: {
    before: (move: string) => `${move} before liquidation starts`,
    open: 'This loan can be liquidated now',
    openText: (protocol: string) =>
      `Someone may already be doing it. Open ${protocol} and check before you pay anything.`,
    unsure: 'We cannot tell how much room you have',
    unsureText: (ago: string, move: string) =>
      `The contract still uses a price from ${ago}. At that price, ${move}, but the market may have moved more than that.`,
    noTrigger: 'No single price is close to starting a liquidation',
    noTriggerText: 'Several prices moving together still can. Try it in Scenario.',
    noDebt: 'No debt, so nothing to liquidate',
    noDebtText:
      'This loan only holds collateral. If it borrows, its distance to liquidation will appear here.',
    usesPrice: (ago: string) =>
      `The contract uses a price from ${ago}. The market may have moved since, so your real room can be smaller.`,
    health: 'Health',
    healthNote: 'liquidation starts below 1',
    price: 'Liquidation price',
    passed: 'Passed',
    none: 'None',
    inUse: 'Price in use',
    withPrice: 'at the price in use',
    withOldPrice: 'with an old price',
    disagreeTitle: 'Our number and the protocol’s differ',
    disagreeText: (theirs: string) =>
      `The protocol says ${theirs}. Do not rely on either until you have checked there.`,
    noBorrowTitle: 'This pool takes no new loans',
    noBorrowText: 'You can still repay, add collateral and withdraw.',
    frozenTitle: 'This pool is frozen',
    frozenText: 'You can still repay and withdraw. Nobody can borrow or add collateral.',
    drawing: 'Your room, layer by layer',
    drawingText: 'Each layer is a 5% move in price. The line at the bottom is liquidation.',
    asset: 'Asset',
    slide: 'Slide to see what is left.',
    healthWould: (health: string) => `Health would be ${health}.`,
    healthOpen: (health: string) =>
      `Health would be ${health}, and anyone could liquidate this loan.`,
    withPlan: (health: string) => `With your plan, ${health}.`,
    withPlanNoDebt: 'With your plan there would be no debt left.',
  },

  drawing: {
    left: 'Left',
    lastKnown: 'Last known',
    lost: 'Lost in the move',
    gained: 'Gained with your plan',
    ofRoom: 'of room now',
    after: 'after the move',
    today: 'today',
    withPlan: 'with your plan',
    still: 'still left',
    nothing: 'nothing left',
    starts: (price: string) => `Liquidation starts at ${price}`,
    startsHere: 'Liquidation starts here',
    isOpen: 'Liquidation is open',
    allLoans: 'The loans drawn to the same scale',
  },

  cost: {
    title: 'What a liquidation would cost you',
    start: (name: string, price: string) => `When it starts, with ${name} at ${price}.`,
    past: (name: string, price: string) => `If nobody starts it until ${name} is at ${price}.`,
    now: 'At the prices in use now.',
    evenly: 'When it starts, if all your collateral loses value alike.',
    how: 'Somebody pays part of your debt and takes collateral worth more. You lose the difference.',
    lose: 'You would lose',
    upTo: 'You would lose up to',
    early: 'if somebody acts early',
    late: 'if nobody does for 17 minutes',
    share: (share: string) => `${share} of your collateral`,
    repaid: 'Debt they pay for you',
    taken: 'Collateral they take',
    of: (total: string) => `of ${total}`,
    xoxno:
      'This is the most that a single liquidation takes at that price. It can take less, and there can be another one if prices keep moving. It comes from the rules that XOXNO publishes, because we have not seen a real one to compare it with.',
    blend:
      'Blend auctions your collateral, so the cost depends on when somebody takes it. The three auctions we saw in December 2026 were taken after 15 minutes and cost about 1% of the debt they paid. After 17 minutes the cost keeps growing, and after 33 all the collateral on offer is lost. There can be another one if prices keep moving.',
    under: 'By then your collateral would not cover the debt, and you could lose all of it.',
  },

  plan: {
    title: 'Plan a repayment or a deposit',
    text: 'See what it does before you do it.',
    kind: 'Type of plan',
    repay: 'Repay',
    add: 'Add collateral',
    amount: 'Amount',
    goal: 'Or go straight to a health of',
    noDebt: 'No debt',
    notEnough: 'Not enough yet: liquidation would still be open.',
    oldPrice: 'Worked out with an old price, so it may not be enough.',
    notNow: 'The pool does not take collateral now.',
    before: 'Before',
    after: 'After',
    go: (protocol: string) => `Go to ${protocol}`,
    text2:
      'Safer only reads. You do this in the protocol, with your own wallet. Fees and your wallet balance are not counted here.',
  },

  holdings: {
    made: 'How the number is made',
    madeText: 'What your collateral counts for, divided by what your debt counts for.',
    has: 'What this account holds',
    asset: 'Asset',
    amount: 'Amount',
    price: 'Price',
    value: 'Value',
    share: 'Share that counts',
    counts: 'Counts as',
    collateral: 'Collateral',
    debt: 'Debt',
    same: 'The protocol publishes the same number.',
    ours: 'Blend does not publish a health factor. This one is our calculation, with the same steps as its contract.',
  },

  unpricedLoan: {
    title: 'There is no health factor right now',
    lead: (asset: string) =>
      `The protocol does not accept its own price for ${asset} at this moment. Any number here would be a guess, so we show none.`,
    note: 'Only the price is missing',
    noteText:
      'The amounts below come from the contract. Repaying or adding collateral does lower your risk.',
  },

  scenario: {
    start: 'What if prices move?',
    lead: 'Move several prices at once and see every loan react.',
    none: 'None of your loans would be liquidated at these prices',
    one: (loan: string) => `${loan} could be liquidated at these prices`,
    many: (count: number, all: number) =>
      `${count} of your ${all} loans could be liquidated at these prices`,
    prices: 'Prices',
    pricesText: 'Change from the price each contract uses.',
    presets: 'Everything but dollars',
    today: 'Today',
    left: 'What is left',
    health: (loan: string) => `${loan}, health`,
    caution:
      'This is arithmetic, not a forecast. In a real fall, prices, interest and fees move together, and a liquidation can come first.',
  },

  foot: 'Safer only reads. It cannot move funds, stop a liquidation or warn you when you are away.',
};

/** Every language says the same things, so a missing text does not compile. */
export type Messages = Widen<typeof en>;

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : { [K in keyof T]: Widen<T[K]> };

export { en };
