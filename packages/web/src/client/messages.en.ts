import type { ActFailure } from '../shared/testnet.ts';
import type { DemoStep } from './demo.ts';
import type { Often } from './history.ts';
import type { Level } from './risk.ts';
import type { WalletProblem } from './wallet.ts';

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
    open: 'Open the app',
    openShort: 'Open',
    demo: 'Live rescue',
    about: 'What is Safer?',
    more: 'More about Safer',
    docs: 'Documentation',
    overview: 'Overview',
    scenario: 'Scenario',
    method: 'Method',
    practice: 'Practice',
    loans: 'Loans',
    sections: 'Sections',
    skip: 'Skip to the content',
    language: 'Español',
    languageShort: 'ES',
    languageLabel: 'Cambiar a español',
    light: 'Use the light theme',
    dark: 'Use the dark theme',
    readAgain: 'Read again',
    readOnly: (network: string) =>
      network === 'testnet' ? 'Stellar testnet. Test money.' : `Stellar ${network}. Read only.`,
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

  /** A loan as a tower that somebody can bring down. */
  tower: {
    /** The heavy word on top. Only letters that `letters.ts` can cut. */
    word: (falls: boolean) => (falls ? 'FALL?' : 'RISE?'),
    ask: 'How far can it',
    lead: 'Every layer is a 5% drop in price. When none are left, others can sell your collateral to cover your debt.',
    layers: 'Every layer is a 5% move in price.',
    invented:
      'Invented loan: 18,000 XLM as collateral, 1,071 USDC owed. The net is a payment you sign beforehand. Somebody has to send it in time, so it is no guarantee. Today it works on testnet only.',
    crash: (falls: boolean) => (falls ? 'Crash the price' : 'Send the price up'),
    net: { off: 'Safety net', on: 'Net is up', used: 'Another net' },
    sound: 'Sound',
    again: 'Raise it without a net',
    againNet: 'Raise it with a net',
    lost: (at: string) => `Liquidated at ${at}`,
    lostText:
      'Whoever repays the debt takes collateral, plus a bonus. If the price comes back tomorrow, that collateral does not.',
    today: 'Today',
    now: 'Now',
    left: (room: string) => `${room} left`,
    priceOf: (asset: string) => `Price of ${asset}`,
    value: (price: string, room: string) => `${price}, ${room} left before liquidation`,
    starts: 'Liquidation starts at',
    startsNow: 'Liquidation now starts at',
    paid: (amount: string) => `The net paid ${amount}. It is used up now.`,

    yours: 'Your loan, as it is now',
    open: 'See the whole loan',
    another: 'Look up another address',
    couldLose: (at: string) => `At ${at} you could be liquidated`,
    pretend:
      'Move the price as you like: this only simulates it, and signs and moves nothing. Safety nets work on testnet only, for now.',
    view: 'See it as a tower',
  },

  home: {
    oneClick: 'One click, on the test network of Stellar. No wallet and no real money.',
    play: 'Or play with this invented loan:',
    close: 'How high do you stand?',
    closeText:
      'Paste your address and your own tower goes up. It takes some seconds, and no wallet.',
    closeAsk: 'Raise my tower',
    steps: 'From an address to a decision',
    lookUp: 'Paste an address. We find its loans on XOXNO and Blend v2.1.',
    test: 'Test',
    testText: 'Move one price or several, and see which loan falls first.',
    plan: 'Plan',
    planText: 'See what a repayment or a deposit gains you before you make it.',
    net: 'A repayment that waits for you',
    netText:
      'Sign it once, today. If your health falls below your limit while you sleep, somebody else can send it for you, and all that they can do with it is pay your debt.',
    netParts: [
      [
        'You keep the loan',
        'It stays in XOXNO or Blend, in your name. There is no contract of ours.',
      ],
      ['You keep the keys', 'Whoever watches holds a signature for one payment, that expires.'],
      ['It pays once', 'Stellar takes each signature a single time, and refuses any change to it.'],
    ],
    ownPace: 'Do it step by step',
    contracts: 'It reads the contracts, not a copy',
    contractsText:
      'Each protocol decides with its own prices and rules, so we read those, and show how old each price is.',
    compared: 'Compared with the contracts themselves',
    comparedMainnet: 'Mainnet loans that matched',
    comparedTestnet: 'Test network loans that matched',
    comparedMainnetOn: 'every one we found on 29 December 2026',
    comparedOn: '25 and 28 December 2026',
    comparedText: 'A match on one day is evidence, not a guarantee. Protocols change their rules.',
    seeMethod: 'See the method',
    limits: 'What Safer will not do',
  },

  /** Where the app starts. */
  start: {
    title: 'Whose loan do you want to see?',
    lead: 'Paste a Stellar address and its tower goes up, with what its contracts say right now. It only reads, so you need no wallet.',
    without: 'No loan at hand? Try one of these',
    demo: [
      'See a loan being rescued',
      'One click opens a real loan on the test network, brings it down and lets its net save it.',
    ],
    practice: [
      'Do it yourself',
      'Open a loan with test money, sign its net, try to steal with it, and make it fall.',
    ],
    example: ['Look around first', 'Three invented loans, to see all that Safer says about one.'],
    openExample: 'Open the example',
    nets: 'Your safety nets',
    netsText: 'The ones that you signed in this browser, on the test network.',
  },

  /** A whole rescue on testnet with one press. */
  demo: {
    watch: 'Watch a real rescue',
    title: 'Watch a loan being rescued',
    lead: 'One click opens a real loan, signs its safety net, tries to steal with it, brings the loan down, and lets the net repay it. The loan, its fall and the rescue are real transactions on the test network of Stellar.',
    on: (protocol: string) => `Rescue one on ${protocol}`,
    key: 'It uses a practice key that this browser makes and keeps. No wallet, no real money.',
    slowly: 'I would rather do each step myself',
    again: 'Try again',
    saved: 'The net saved it',
    savedText: (seconds: number) =>
      `${seconds} seconds from your click. Once the loan was down, nobody had to sign anything. Without the net it would still be there.`,
    stopped: 'It stopped halfway',
    moved: (protocol: string) =>
      `The other test market had nothing left to lend, so this one is on ${protocol}.`,
    mine: 'Look up my own loan',
    seeNet: 'Open this safety net',
    see: 'See it',
    steps: {
      open: { name: 'Open a real loan', now: 'Opening a real loan' },
      sign: { name: 'Sign a repayment for later', now: 'Signing its safety net' },
      steal: { name: 'Try to steal with that signature', now: 'Trying to steal with it' },
      fall: { name: 'Bring the loan down', now: 'Bringing the loan down' },
      rescue: { name: 'Let the net repay it', now: 'The net has it' },
      return: { name: 'Give the test money back', now: 'Giving the money back' },
    } satisfies Record<DemoStep, { readonly name: string; readonly now: string }>,
    opened: (collateral: string, debt: string, health: string) =>
      `${collateral} as collateral, ${debt} owed. Health ${health}.`,
    signed: (paid: string, limit: string) => `Pay ${paid} if health falls below ${limit}.`,
    refused: (times: number) =>
      times === 1 ? 'Stellar refused the only try.' : `Stellar refused all ${times} tries.`,
    falling: 'Collateral was taken out. Waiting for the net.',
    fell: (health: string) => `Collateral was taken out, and health fell to ${health}.`,
    paid: (paid: string, health: string) => `It paid ${paid}, and health is ${health} again.`,
    returned: 'So that whoever comes next can borrow it too.',
  },

  limits: [
    [
      'It cannot stop a liquidation',
      'It shows you how far it is and what moves it. Acting is up to you.',
    ],
    [
      'It does not watch while you are away',
      'This page reads your loan when you open it. To hear at night that a price fell, run the command that writes to your Telegram.',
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
    signing: 'What happens when you sign',
    signingText:
      'Only on testnet. Safer prepares the payment, your browser or your wallet signs it, and Safer sends it. The key never leaves your side. A safety net is in the address of its page, and Safer sees it when that page looks at the loan, but does not store it. Whoever has that address can send it, and only you can cancel it.',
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
    noPrice: 'No price',
    byItself: 'starts it on its own',
    startsHere: 'Liquidation starts here',
    after: 'after the move',
    today: 'today',
    withPlan: 'with your plan',
    starts: (price: string) => `Liquidation starts at ${price}`,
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
    rehearse: 'Rehearse it',
    accepted: 'The contract would take it',
    acceptedText: 'It has the loan and the wallet has the money.',
    short: 'That wallet does not have enough',
    shortText: 'It cannot pay this amount yet.',
    wouldRefuse: 'The contract would refuse it',
    wouldRefuseText: (code: string) => `It answered with an error${code}.`,
    rehearsedAt: (ledger: string) =>
      `We asked it at ledger ${ledger}, and nothing was signed or sent.`,
    repayNow: 'Repay now',
    addNow: 'Add it now',
    done: 'Paid',
    testMoney: 'Test money, in a real contract. Your wallet signs it and Safer sends it.',
    text2:
      'Safer only reads. You do this in the protocol, with your own wallet. Fees and your wallet balance are not counted here.',
  },

  check: {
    title: 'Do not take our word for it',
    xoxno: 'Ask the contract of XOXNO for the health of this loan, and see it next to ours.',
    blend:
      'Blend publishes no health, but it refuses anything that leaves a loan below its limit. So we say the most that it would let out of this one, and ask it about that and about one unit more. Nothing is signed or sent.',
    ask: 'Ask the contract',
    again: 'Ask again',
    asking: 'Asking…',
    contract: 'The contract',
    borrow: 'Borrow',
    withdraw: 'Withdraw',
    allowed: 'Allowed',
    refused: 'Refused',
    unclear: 'Another rule stopped it',
    equal: 'Equal in all 18 decimals.',
    exact: 'Our limit is exact, to the last unit.',
    different: 'They are different. Do not rely on our number.',
    inconclusive: 'The answer says nothing about health.',
    nothing: 'This loan leaves nothing to ask the contract about.',
    when: (ledger: string, seconds: string) =>
      `Both from ledger ${ledger}, asked in ${seconds} seconds.`,
    failed: 'The contract did not answer',
    failedText: 'The network may be busy. Try again in a few seconds.',
  },

  practice: {
    title: 'Open a loan with test money',
    lead: 'A real loan on the test network of Stellar, in the contracts of XOXNO or Blend. The money is free and worth nothing. The contracts and the signatures are real.',
    xoxno: 'Lends you dollars against XLM, in an account of your own.',
    blend: 'Lends you dollars against XLM, in its test pool.',
    open: 'Open a practice loan',
    varial: 'Use Varial',
    connect: 'Connect Varial',
    key: 'Without a wallet, this browser makes a key that is only for practice. It stays here, and not even this page can read it. Safer never has it.',
    working: 'Waiting for Stellar',
    signing: 'Waiting for your signature',
    stopped: 'It stopped halfway',
    steps: {
      fund: 'Get free test money',
      trust: 'Let the account hold dollars',
      supply: 'Leave 400 XLM as collateral',
      borrow: 'Borrow dollars, to a health of 1.30',
    },
    owe: (health: string) => `Owe dollars, to a health of ${health}`,
    copy: 'Practise with a copy',
    copyTitle: (health: string) => `Open a copy with a health of ${health}`,
    copyLead:
      'A loan on the test network of Stellar that is as near to liquidation as the real one, in the same protocol. It is smaller, with XLM and dollars that are free and worth nothing. The real loan does not change.',
    copyNear: (real: string, copied: string) =>
      `The real one is at ${real}, and ${copied} is the nearest that we open.`,
    see: 'See it on Stellar',
    inOne: 'Or see all of it in one click.',
    guide: 'The way to a rescue',
    stops: {
      open: 'Open a loan',
      sign: 'Sign its net',
      steal: 'Try to steal',
      fall: 'Make it fall',
      return: 'Give it back',
    },
  },

  net: {
    title: 'Sign a safety net',
    text: 'A repayment that you sign today and that waits. If health falls below your limit, anyone who has it can send it, and it can only pay this debt.',
    notYours:
      'Only the owner of this loan can sign for it. Connect the wallet that opened it, or open one of your own with test money.',
    from: 'What pays',
    fromWallet: 'My wallet',
    fromLoan: 'The loan itself',
    fromLoanText: (asset: string) =>
      `Collateral in ${asset} pays the debt in ${asset}, so your wallet can be empty and nothing is sold. If the loan is liquidated anyway, that collateral can go too. If you will not need this money back, repaying today helps more.`,
    fromLoanLeast:
      'XOXNO refuses it when it is too small for how low health is by then. Safer works that out before you sign.',
    lacks: (paid: string) =>
      `Your loan has to hold that as collateral first. Add ${paid} from your wallet, and then sign.`,
    addReserve: 'Add it to the loan',
    lowest: (health: string) => `The protocol takes it while health is above ${health}.`,
    when: 'Repay if health falls below',
    goal: 'And go back to a health of',
    lasts: 'Lasts',
    tooClose:
      'This one is close. With the prices of 2026 it came too late for some loans, above all when nobody looked for hours.',
    ifLess: 'If the wallet holds less by then',
    half: 'Pay half',
    nothing: 'Pay nothing',
    how: 'How it pays',
    inOne: 'All at once',
    inTwo: 'In two steps',
    summaryOfTwo: (
      from: 'wallet' | 'loan',
      [limit, paid]: [string, string],
      [lower, rest]: [string, string],
    ) =>
      `If health falls below ${limit}, repay ${paid} ${from === 'loan' ? 'with collateral of the loan' : 'from your wallet'}. If it still falls below ${lower}, repay ${rest} more. Each step is half of the amount in the plan.`,
    asksForTwo: (times: number) =>
      `Your wallet will ask you to sign ${times} times. Each step has a number of its own, so each pays once at most.`,
    second: 'Second step',
    openSecond: 'Open it alone',
    asks: (times: number) =>
      `Your wallet will ask you to sign ${times} times. All of them carry one number, so only one can ever be used.`,
    days: (count: number) => (count === 1 ? '1 day' : `${count} days`),
    summary: (from: 'wallet' | 'loan', limit: string, paid: string) =>
      `If health falls below ${limit}, repay ${paid} ${from === 'loan' ? 'with collateral of the loan' : 'from your wallet'}. To choose the amount yourself, change it in the plan.`,
    lifts: (health: string) =>
      `Sent right at your limit, it would lift health to ${health}. After a deeper fall it ends lower.`,
    liftsAll: 'It repays the whole debt, so nothing would be left to liquidate.',
    atOnce: (health: string) =>
      `Health is ${health} now, below that limit, so it would be sent right after you sign.`,
    sign: 'Sign it for later',
    onlyRepay: 'A safety net repays debt. Choose Repay in the plan to sign one.',
    kept: 'Open it to watch',
    keptUsed: 'Already used',
    keptLine: (limit: string, paid: string) => `Below ${limit}, repay ${paid}`,

    onTestnet: 'Safety net on testnet',
    looking: 'Looking at the loan',
    cannot: 'We could not look at this safety net',
    waiting: 'Waiting, and watching',
    waitingText: (limit: string, paid: string, place: string) =>
      `While this page is open it looks every 15 seconds. If health falls below ${limit}, it repays ${paid} to ${place}.`,
    sent: 'It repaid the loan',
    sentOffset: (paid: string, place: string) =>
      `Health was below the limit, so ${place} took ${paid} of collateral and paid the debt with it. Nothing left the wallet of the borrower, and Safer has no key.`,
    sentText: (paid: string, place: string) =>
      `Health was below the limit, so ${paid} went from the wallet of the borrower to ${place}. Safer sent it without having any key.`,
    calledOff: 'It called off the liquidation',
    calledOffText: (paid: string, place: string) =>
      `A liquidation had begun on ${place}. The second signature repaid ${paid} and called it off, all at once.`,
    used: 'Already used, or cancelled',
    usedText: 'Stellar takes each signature once, so nobody can send it again.',
    cancel: 'Cancel it',
    cancelled: 'Cancelled',
    cancelledText:
      'Its owner used up the number in the signature, so Stellar refuses it, whoever still has a copy.',
    expired: 'It expired',
    expiredText: 'Nobody can send it any more. Whoever owes can sign another one.',
    short: 'The wallet does not have enough',
    shortText: (paid: string) =>
      `It would pay ${paid}, and the wallet of the borrower holds less. It works again once the money is there.`,
    shortInLoan: 'The loan does not hold enough',
    shortInLoanText: (paid: string) =>
      `It would pay ${paid} with collateral of the loan. The loan holds less of it now, or its health is too low for the protocol to take it.`,
    auction: 'Its liquidation has begun',
    auctionText:
      'Blend refuses a plain repayment while a liquidation is open. Whoever owes can still repay and call it off in one call, or sign a new safety net, which also works then.',
    forged: 'The signature is not for this',
    forgedText: 'Somebody changed something in it, so Stellar refuses it. Ask for the original.',
    refused: 'The protocol would refuse it now',
    refusedText:
      'The loan may have changed since it was signed. Whoever owes can sign another one.',
    tries: {
      fall: {
        title: 'See it work',
        text: 'Nobody can move a price on the test network. So take collateral out of your loan until its health is below your limit, and watch what happens here.',
        button: 'Make it fall',
        busy: 'Taking collateral out',
      },
      settle: {
        title: 'Done? Give the test money back',
        text: 'The test markets lend a limited amount, and everybody who practises shares it. This repays your loan with what is left in your practice wallet.',
        button: 'Repay the rest',
        busy: 'Repaying',
      },
    },
    settled: 'You gave the test money back. Thank you.',
    seeFall: 'See the fall',
    healthNow: 'Health now',
    before: (health: string) => `it was ${health}`,
    limit: 'Your limit',
    limitNote: 'it repays below this',
    pays: 'It repays',
    paysNote: 'once, and nothing more',
    paysOr: (less: string) => `or ${less} if the wallet holds less`,
    paidLess: 'the wallet held less than all of it',
    holdsLess: (less: string) =>
      `The wallet holds less than that now, so today it would pay ${less}.`,
    lastsNote: 'set in the signature',
    liquidation: 'Liquidation',
    seeTransaction: 'See the transaction',
    seeLoan: 'See the loan',
    renew: 'Sign another like it',
    renewSoon:
      'This one ends soon. You can sign another with the same limit and amount. Both could pay until this one ends, unless you cancel it.',
    lookNow: 'Look now',
    watching: (ago: string | null) =>
      `Looked ${ago ?? 'just now'}. Keep this page open, or leave it with somebody.`,
    can: 'What whoever has it can do',
    allowed: 'What the signature allowed',
    promises: [
      ['Pay this debt', 'That amount, to that loan, from the wallet of the borrower. Once.'],
      ['Nothing else', 'It cannot take money out, borrow or change the loan.'],
      ['Until you cancel it', 'Only you can, and then every copy is worthless.'],
      [
        'Send it early',
        'Stellar checks the payment and not your health, so the limit is a promise of whoever watches.',
      ],
    ],
    offsetPromise: [
      'Pay this debt',
      'That amount, to that loan, with collateral of the same asset that is in it. Once.',
    ],
    bothTimes: [
      'Also in a liquidation',
      'One of the signatures repays and calls it off. All of them carry one number, so only one can ever be used.',
    ],
    lessToo: [
      'Pay less, if there is less',
      'You signed half of the amount too. Safer sends that one only when the wallet cannot pay all of it. Whoever has them could send either.',
    ],
    misuse: {
      title: 'Try to steal with it',
      text: 'Whoever has this page has the signature. So put it on other calls, and see what Stellar says. Nothing is sent.',
      button: 'Try to steal',
      busy: 'Asking Stellar',
      again: 'Try again',
      tries: {
        'as signed': 'Send it as it was signed',
        steal: 'Send the money to another wallet',
        'take out': 'Take the collateral out',
        'pay more': 'Pay twice as much',
      },
      taken: 'Stellar would take it. This is the only thing that the signature allows.',
      refused: 'Refused. The signature is not for this.',
      otherwise: 'Refused for another reason. This is what Stellar said:',
    },
    happened: 'What just happened',
    story: (
      health: string,
      limit: string,
      place: string,
      fell: boolean,
      from: 'wallet' | 'loan',
    ) => [
      ['The borrower signed', 'One repayment, and nothing else. The key stayed with them.'],
      ...(fell
        ? [['Health fell', 'The borrower took collateral out, and signed nothing more.']]
        : []),
      [
        'Safer looked',
        `Health was ${health}, below ${limit}, so it sent the signature and paid the fee.`,
      ],
      [
        'Stellar checked it',
        `The signature allowed that payment, so ${place} took it from ${from === 'loan' ? 'the collateral' : 'the wallet'}.`,
      ],
    ],
    share: 'Leave it with somebody',
    shareText:
      'Give the address of this page to whoever will watch with you. The first one to send it wins, and it is paid once.',
    copy: 'Copy the address',
    copyCommand: 'Copy the command',
    copied: 'Copied',
    command: 'Or leave a computer watching:',

    teaser: 'Sign a repayment that waits for you',
    teaserText:
      'A safety net repays your debt if health falls below your limit, while you keep the loan and the keys. It only works on the test network for now, with money that is worth nothing.',
  },

  problems: {
    invalid: ['That cannot be right', 'Something in it is damaged or incomplete.'],
    busy: ['Too many people at once', 'Nothing was done. Try again in a few seconds.'],
    unreachable: [
      'We lost the test network halfway',
      'We do not know if it was done. Read the loan again before you try once more.',
    ],
    refused: ['Stellar or the protocol said no', 'Nothing was paid. This is what it said:'],
    'no-keys': [
      'This browser cannot make a key',
      'It may be too old, or in a private window. Try another one, or use Varial.',
    ],
    'no-varial': [
      'Varial did not answer',
      'Install its extension, or open a practice loan without a wallet.',
    ],
    'wrong-network': ['Varial is on another network', 'Choose Test Net in Varial and try again.'],
    rejected: ['You did not sign it', 'Nothing was sent.'],
  } satisfies Record<ActFailure | WalletProblem, readonly [string, string]>,

  history: {
    often: (fall: string, [week, weeks]: Often, [month, months]: Often) =>
      `In 2026, XLM fell ${fall} or more within a week of ${week} days out of ${weeks}, and within four weeks of ${month} out of ${months}.`,
    never: (fall: string) => `In 2026, XLM never fell ${fall} within four weeks.`,
    next: 'Another year can be different.',
    how: 'How we counted',
  },

  interest: {
    alone: (time: string) =>
      `If no price moved, interest alone would bring this loan to liquidation in ${time}.`,
    never:
      'If no price moved, interest alone would not bring this loan to liquidation within five years.',
    rates: (debt: string, collateral: string) =>
      `At the rates of now, a year adds ${debt} to the debt and ${collateral} to the collateral. They change all the time.`,
    days: (count: number) => (count === 1 ? 'about a day' : `about ${count} days`),
    months: (count: number) => `about ${count} months`,
    years: (count: number) => `about ${count} years`,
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

  foot: 'On mainnet Safer only reads. It holds no keys and cannot promise to stop a liquidation. What signs, signs on testnet.',
};

/** Every language says the same things, so a missing text does not compile. */
export type Messages = Widen<typeof en>;

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : { [K in keyof T]: Widen<T[K]> };

export { en };
