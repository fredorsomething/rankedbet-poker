/**
 * Guides at /learn. Plain text with two bits of markup: [text](/path) links and **bold**.
 * Keep every claim true to how the site works: no rake, the house pays Solana network fees,
 * card deposits go through a third-party provider that may charge or verify, 18+, local laws apply.
 */

export type Article = {
  slug: string;
  title: string;
  description: string;
  updated: string;
  sections: { h: string; p: string[] }[];
  faq: { q: string; a: string }[];
  related: string[];
};

export const ARTICLES: Article[] = [
  {
    slug: "no-kyc-poker",
    title: "No-KYC poker: play online without sending ID",
    description: "How no-KYC poker works, what you skip, what still applies, and how to play Hold'em and Omaha for USDC without uploading documents.",
    updated: "2026-12-22",
    sections: [
      {
        h: "What no-KYC means",
        p: [
          `KYC stands for "know your customer". On most online poker sites it means uploading a passport or driver's licence, a selfie and a utility bill before you can cash out. Approval can take days, and your documents sit on someone else's servers.`,
          `No-KYC poker skips that step. On [rankedbet.com](/) you sign in, a Solana wallet is created for you, and you can sit at a table straight away. We never ask for ID, a selfie or proof of address.`,
        ],
      },
      {
        h: "How it works without ID",
        p: [
          `Your balance is USDC in your own wallet, not a number in our database. When you buy in, the amount moves from your wallet to the table. When you leave, your stack goes straight back to your wallet. Because we never hold your money between sessions, there's no account balance for us to freeze while we "verify" you.`,
          `Withdrawing is a normal onchain transfer to any Solana address you choose. Minimum $1, and we pay the network fee.`,
        ],
      },
      {
        h: "What still applies",
        p: [
          `No KYC doesn't mean no rules. You must be 18 or older, and you're responsible for following the laws where you live. If you deposit with a card, the card provider runs its own checks and may ask for verification. That's their process, not ours. Paying with crypto you already hold avoids it.`,
          `Blockchains are public. Your wallet address and its transfers can be seen by anyone, even though your name isn't attached to them by us.`,
        ],
      },
      {
        h: "Getting started",
        p: [
          `Open the [lobby](/), pick a No-Limit Hold'em or Pot-Limit Omaha table, and add USDC. If you'd rather try it first, the free tables use play chips, and you can claim 1,000 a day on the [rewards page](/rewards).`,
        ],
      },
    ],
    faq: [
      { q: "Do I need to upload ID to play on rankedbet.com?", a: "No. You sign in and play. We never ask for ID, a selfie or proof of address." },
      {
        q: "Can I withdraw without verification?",
        a: "Yes. Withdrawals are onchain USDC transfers to any Solana address, minimum $1, with the network fee paid by us.",
      },
      { q: "Is no-KYC poker legal?", a: "It depends on where you live. You must be 18+ and follow your local laws." },
    ],
    related: ["anonymous-online-poker", "how-to-choose-a-no-kyc-poker-site", "self-custody-poker"],
  },
  {
    slug: "no-rake-poker",
    title: "No-rake poker: why 0% rake changes your win rate",
    description: "Rake is the cut a poker site takes from every pot. Here's what it costs you, and how rankedbet.com runs cash games with 0% rake.",
    updated: "2026-12-22",
    sections: [
      {
        h: "What rake is",
        p: [
          `Rake is the fee a poker room takes from each pot, usually 3% to 5% with a cap per hand. It's taken whether you win or lose the hand, and it's the main way most poker sites make money.`,
          `At [rankedbet.com](/) the rake is 0%. The full pot goes to the winner on every hand, at every stake.`,
        ],
      },
      {
        h: "What rake costs you",
        p: [
          `At small stakes, rake often adds up to more than a good player's profit. A player who wins 5 big blinds per 100 hands before rake can easily pay 6 to 10 big blinds per 100 in rake at micro stakes. That's a winning player turned into a losing one.`,
          `See [how rake eats your bankroll](/learn/how-rake-costs-you) for the numbers worked through.`,
        ],
      },
      {
        h: "No hidden fees elsewhere",
        p: [
          `No rake isn't much use if the fees come back somewhere else. Here there's no buy-in fee, no withdrawal fee, and we pay the Solana network fee on deposits to tables and on withdrawals. If you buy USDC with a card, the card provider may charge its own fee.`,
        ],
      },
      {
        h: "Where to play",
        p: [`Every cash table in the [lobby](/) is rake-free: No-Limit Hold'em from $0.01/$0.02 up to $1/$2, Pot-Limit Omaha, 6-max and heads-up.`],
      },
    ],
    faq: [
      { q: "Does rankedbet.com take rake?", a: "No. Rake is 0% on every cash table. The winner gets the whole pot." },
      {
        q: "Are there other fees?",
        a: "No buy-in or withdrawal fees, and we pay Solana network fees. Card purchases of USDC may carry the card provider's fee.",
      },
      {
        q: "How much does rake usually cost?",
        a: "Typically 3% to 5% of each pot with a cap, which can be more than a winning player's profit at small stakes.",
      },
    ],
    related: ["how-rake-costs-you", "usdc-poker", "no-kyc-poker"],
  },
  {
    slug: "solana-poker",
    title: "Solana poker: fast, cheap transactions at the table",
    description:
      "Why rankedbet.com runs on Solana: buy-ins and cash-outs that settle in seconds, tiny network fees we cover, and USDC instead of a volatile coin.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Why Solana",
        p: [
          `Poker needs money to move quickly. You buy in, you leave, you move to another table. On Solana a transfer confirms in a couple of seconds and the network fee is a fraction of a cent, which makes it practical to settle every buy-in and cash-out onchain.`,
          `At [rankedbet.com](/) we pay that network fee for you, so you don't need to keep SOL in your wallet.`,
        ],
      },
      {
        h: "What happens onchain",
        p: [
          `When you sit down, USDC moves from your wallet to the table. When you stand up, your stack moves back. Withdrawals go from your wallet to any Solana address you choose. Each of these is a real transaction you can look up on a block explorer.`,
          `The cards themselves are dealt by our server, so play is instant, and each shuffle is [provably fair](/learn/provably-fair-poker): every card is sealed before the deal, and the players' own random numbers decide which ones come out.`,
        ],
      },
      {
        h: "What you need",
        p: [
          `Nothing to install. Sign in and a Solana wallet is created for you. Add USDC from another wallet or an exchange, or buy it with a card. See [deposits with card or crypto](/learn/poker-with-card-or-crypto).`,
        ],
      },
    ],
    faq: [
      { q: "Do I need SOL to play?", a: "No. We pay the Solana network fees for buy-ins and withdrawals." },
      { q: "Which token do tables use?", a: "Cash tables use USDC, a dollar stablecoin. Free tables use play chips with no cash value." },
      { q: "How fast are cash-outs?", a: "When you leave a table your stack goes back to your wallet in one Solana transaction, usually within seconds." },
    ],
    related: ["usdc-poker", "onchain-poker-explained", "fast-poker-withdrawals"],
  },
  {
    slug: "usdc-poker",
    title: "USDC poker: play for dollars, not a volatile coin",
    description: "Playing poker in USDC means your stack is worth the same tomorrow as today. How USDC tables work on rankedbet.com.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Why play in a stablecoin",
        p: [
          `Many crypto poker sites price everything in Bitcoin or their own token. Win a pot on Monday and it can be worth 10% less by Friday. That makes it hard to track results or manage a bankroll.`,
          `USDC is a stablecoin designed to track the US dollar one-to-one. A $0.05/$0.10 table on [rankedbet.com](/) means five and ten cents, and a $20 stack is $20 when you cash out.`,
        ],
      },
      {
        h: "How USDC tables work",
        p: [
          `Your USDC sits in your own Solana wallet. Buy in for any amount in the table's range, and that amount moves to the table. Leave and the stack comes back. Withdraw to any Solana address, minimum $1, with the network fee paid by us.`,
          `Stakes run from $0.01/$0.02 No-Limit Hold'em up to $1/$2, plus Pot-Limit Omaha from $0.02/$0.05. All with 0% rake.`,
        ],
      },
      {
        h: "Getting USDC",
        p: [
          `Send USDC on Solana from an exchange or another wallet, or use the deposit button to swap other tokens or buy with a card. More in [poker with card or crypto](/learn/poker-with-card-or-crypto).`,
        ],
      },
    ],
    faq: [
      { q: "What is USDC?", a: "A stablecoin that tracks the US dollar one-to-one. rankedbet.com uses USDC on Solana." },
      { q: "Can I deposit other tokens?", a: "Yes. The deposit flow can swap other tokens to USDC, or you can buy with a card." },
      { q: "What are the stakes?", a: "No-Limit Hold'em from $0.01/$0.02 to $1/$2 and Pot-Limit Omaha from $0.02/$0.05, all with no rake." },
    ],
    related: ["bitcoin-vs-stablecoin-poker", "usdc-bankroll-management", "solana-poker"],
  },
  {
    slug: "onchain-poker-explained",
    title: "Onchain poker explained: what's on the blockchain and what isn't",
    description: "A plain explanation of onchain poker: where your money lives, what gets recorded on Solana, and how the deal stays fair.",
    updated: "2026-12-22",
    sections: [
      {
        h: "The short version",
        p: [
          `"Onchain poker" gets used for a lot of things. At [rankedbet.com](/) it means your money lives in your own wallet and every buy-in, cash-out and withdrawal is a Solana transaction. The game itself runs on our server so it's fast, and the shuffle can be checked after every hand.`,
        ],
      },
      {
        h: "On the blockchain",
        p: [
          `Your USDC balance, held in your wallet. Buy-ins from your wallet to the table. Cash-outs from the table back to your wallet. Withdrawals to any address. Anyone can verify these on a block explorer.`,
        ],
      },
      {
        h: "Off the blockchain",
        p: [
          `Dealing cards, betting rounds and the clock. Putting every bet onchain would add seconds of delay to each action, so the hand runs on the server and only money movements settle onchain.`,
          `To keep the deal honest, every card in the deck is sealed with its own SHA-256 hash before the hand, and random numbers from the players decide which sealed cards are dealt. Afterwards you can check every card you were shown. See [provably fair poker](/learn/provably-fair-poker).`,
        ],
      },
      {
        h: "Why it matters",
        p: [
          `On a traditional site your balance is a line in their database, and they decide when you get it. Here, money not on a table is in your wallet, and only you can move it.`,
        ],
      },
    ],
    faq: [
      {
        q: "Is every bet recorded on the blockchain?",
        a: "No. Buy-ins, cash-outs and withdrawals are onchain; the hand itself runs on the server for speed and is provably fair.",
      },
      { q: "Who holds my money?", a: "You do. Money not on a table stays in your own Solana wallet." },
    ],
    related: ["provably-fair-poker", "self-custody-poker", "solana-poker"],
  },
  {
    slug: "provably-fair-poker",
    title: "Provably fair poker: check every shuffle yourself",
    description: "How a provably fair deal works: every card sealed before the hand, player randomness in the shuffle, and a check you can run after.",
    updated: "2026-12-22",
    sections: [
      {
        h: "The problem it solves",
        p: [
          `Online you can't watch the dealer. You have to trust the site didn't change the deck mid-hand. Provably fair dealing replaces that trust with something you can check.`,
        ],
      },
      {
        h: "How it works on rankedbet.com",
        p: [
          `Before each hand the server shuffles a deck and seals all 52 cards separately, each with its own SHA-256 hash. One fingerprint covering all 52 is published. Each player's browser has already sealed a random number of its own, and that list is published with the fingerprint.`,
          `Only then do the browsers open their numbers. Mixed together, they decide which sealed cards are dealt and in what order. The server can't know that when it seals the deck, and the players can't see what's sealed.`,
          `After the hand, the cards that were shown are unsealed so you can check them on the [fairness page](/fairness). Folded cards stay sealed for good, so nobody can look up what you threw away.`,
        ],
      },
      {
        h: "What it proves",
        p: [
          `That the deck was fixed before any cards came out, that it didn't change based on how people played, and that your own random number went into the shuffle. Combined with 0% rake, there's no hidden edge for the house.`,
          `What it can't prove is that nobody with access to the server looked at the cards during a hand. No site that deals from its own server can prove that.`,
        ],
      },
    ],
    faq: [
      {
        q: "Can I verify a hand I played?",
        a: "Yes. Open the fairness page and press Verify next to the hand. Your browser checks the sealed cards, the players' numbers and every card you were shown. Sign in to include your own folded cards.",
      },
      { q: "What hash function is used?", a: "SHA-256." },
    ],
    related: ["onchain-poker-explained", "no-rake-poker", "texas-holdem-crypto"],
  },
  {
    slug: "poker-with-card-or-crypto",
    title: "Play poker with a card or crypto",
    description: "Ways to fund a rankedbet.com wallet: USDC on Solana, other tokens swapped to USDC, or a card purchase.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Option 1: send USDC on Solana",
        p: [
          `The simplest route. Copy your wallet address from the wallet page and send USDC on the Solana network from an exchange or another wallet. It shows up in seconds. Make sure you choose Solana as the network; USDC sent on another chain to a Solana address won't arrive.`,
        ],
      },
      {
        h: "Option 2: deposit another token",
        p: [`Hold SOL, ETH or something else? The deposit button can take other tokens, from other chains too, and deliver USDC to your wallet.`],
      },
      {
        h: "Option 3: pay by card",
        p: [
          `The same deposit flow can buy USDC with a debit or credit card. Card payments are handled by a third-party provider, which may charge a fee and may ask you to verify your identity under its own rules. We don't see or store your card details.`,
        ],
      },
      {
        h: "Then play",
        p: [
          `Once USDC is in your wallet, pick a table in the [lobby](/). When you leave a table, your stack comes back to the same wallet. No rake, and withdrawals have no fee from us.`,
        ],
      },
    ],
    faq: [
      { q: "Can I deposit with a credit card?", a: "Yes, through the deposit flow. The card provider may charge a fee and may require verification." },
      { q: "Which network should I send USDC on?", a: "Solana. USDC sent on a different network won't arrive in a Solana wallet." },
    ],
    related: ["usdc-poker", "no-kyc-poker", "fast-poker-withdrawals"],
  },
  {
    slug: "how-to-choose-a-no-kyc-poker-site",
    title: "How to choose a no-KYC poker site",
    description: "A checklist for picking a no-KYC poker site: who holds your money, rake, withdrawal rules, fairness and player traffic.",
    updated: "2026-12-22",
    sections: [
      {
        h: "1. Who holds your money?",
        p: [
          `The biggest risk with any poker site is that your balance is just a number they control. Look for sites where money off the table sits in a wallet you control. On [rankedbet.com](/) your USDC is in your own Solana wallet between sessions.`,
        ],
      },
      {
        h: "2. What's the rake?",
        p: [`Rake of 3% to 5% per pot adds up fast. Compare the real numbers, including caps. We charge [0% rake](/learn/no-rake-poker).`],
      },
      {
        h: "3. How do withdrawals work?",
        p: [
          `Check minimums, fees, limits and how long they take. Some sites that skip KYC at sign-up ask for it the moment you withdraw. Ours are onchain transfers, $1 minimum, up to five a day, no fee from us.`,
        ],
      },
      {
        h: "4. Is the deal verifiable?",
        p: [`Look for a deck fingerprint published before each hand and a way to check it after. See [provably fair poker](/learn/provably-fair-poker).`],
      },
      {
        h: "5. Can you try it free?",
        p: [`A free mode lets you test the software before you deposit. Our free tables use play chips, and you can claim 1,000 every day.`],
      },
    ],
    faq: [
      {
        q: "What's the most important thing to check?",
        a: "Who controls your money when you're not at a table. Prefer sites where it stays in your own wallet.",
      },
      { q: "Do some no-KYC sites ask for ID at withdrawal?", a: "Some do. Check the withdrawal terms before you deposit." },
    ],
    related: ["no-kyc-poker", "self-custody-poker", "no-rake-poker"],
  },
  {
    slug: "anonymous-online-poker",
    title: "Anonymous online poker: what's private and what isn't",
    description: "What anonymous poker really means: no ID checks, a username at the table, and what remains visible on a public blockchain.",
    updated: "2026-12-22",
    sections: [
      {
        h: "What stays private",
        p: [
          `On [rankedbet.com](/) we don't ask for your name, ID or address. At the table, other players see a username, an avatar and your level. Your sign-in email isn't shown to anyone.`,
        ],
      },
      {
        h: "What's public",
        p: [
          `Solana is a public ledger. Your wallet address and its transactions can be seen by anyone who looks. If you've linked that address to your identity elsewhere, for example by withdrawing from an exchange that verified you, someone could connect the two.`,
          `Card purchases go through a third-party provider that may verify your identity.`,
        ],
      },
      {
        h: "Practical tips",
        p: [
          `Pick a username that isn't your real name. Fund with crypto you already hold rather than a card if you want to avoid provider checks. Withdraw to a wallet you control.`,
          `And remember the basics: 18+ only, and follow the laws where you live.`,
        ],
      },
    ],
    faq: [
      { q: "Can other players see my email?", a: "No. Players see your username, avatar and level." },
      { q: "Is my wallet activity private?", a: "No. Blockchain transactions are public, though we don't attach your name to them." },
    ],
    related: ["no-kyc-poker", "self-custody-poker", "private-poker-games-with-friends"],
  },
  {
    slug: "pot-limit-omaha-crypto",
    title: "Pot-Limit Omaha with crypto: PLO for USDC",
    description: "Play Pot-Limit Omaha for USDC with no rake. Rules, how pot-limit betting works, and the PLO stakes on rankedbet.com.",
    updated: "2026-12-22",
    sections: [
      {
        h: "PLO in one paragraph",
        p: [
          `Pot-Limit Omaha deals you four hole cards instead of two. You must use exactly two of them with exactly three from the board. The most you can raise is the size of the pot. Hands run closer together than in Hold'em, so more money goes in on later streets.`,
        ],
      },
      {
        h: "The two-card rule",
        p: [
          `The rule that trips up new players: four hearts in your hand and one on the board is not a flush. You need two from your hand and three from the board. The table shows your best hand as the board comes, using the correct Omaha rules.`,
        ],
      },
      {
        h: "Pot-limit betting",
        p: [
          `A pot-size raise is: call the current bet, then raise by the size of the pot after your call. The raise slider stops at that number, and the Pot button sets it for you.`,
        ],
      },
      {
        h: "Where to play",
        p: [
          `The [lobby](/) has PLO from $0.02/$0.05 up to $0.50/$1, 6-max, plus a heads-up table and free PLO tables to practise on. All rake-free, all in USDC.`,
        ],
      },
    ],
    faq: [
      { q: "How many cards do you use in Omaha?", a: "Exactly two from your four hole cards and exactly three from the board." },
      { q: "What's the maximum raise in PLO?", a: "The size of the pot after you call." },
      { q: "Is there free PLO?", a: "Yes. Free PLO tables use play chips; claim 1,000 a day." },
    ],
    related: ["texas-holdem-crypto", "free-online-poker", "no-rake-poker"],
  },
  {
    slug: "texas-holdem-crypto",
    title: "Texas Hold'em for crypto: No-Limit Hold'em in USDC",
    description: "Play No-Limit Texas Hold'em for USDC with 0% rake. Stakes, table sizes and how buy-ins and cash-outs work.",
    updated: "2026-12-22",
    sections: [
      {
        h: "The game",
        p: [
          `No-Limit Hold'em is the most played poker game in the world. Two hole cards, five on the board, best five-card hand wins, and you can bet everything in front of you at any time.`,
        ],
      },
      {
        h: "Stakes and tables",
        p: [
          `[rankedbet.com](/) runs NLH from $0.01/$0.02 to $1/$2. Most tables are 6-max; heads-up tables are there for one-on-one games. You buy in for 50 to 200 big blinds.`,
        ],
      },
      {
        h: "Money in, money out",
        p: [
          `Buying in moves USDC from your wallet to the table. Standing up returns your stack to your wallet. There's no rake, so the winner of each pot gets all of it.`,
        ],
      },
      {
        h: "Tools at the table",
        p: [
          `Pre-action buttons like check/fold and call any, bet sizing shortcuts, a hand log, and hand history with your hole cards on your profile. You can also play several tables at once with [multi-tabling](/learn/multi-table-poker).`,
        ],
      },
    ],
    faq: [
      { q: "What stakes are available?", a: "No-Limit Hold'em from $0.01/$0.02 to $1/$2 in USDC." },
      { q: "How much can I buy in for?", a: "Between 50 and 200 big blinds." },
    ],
    related: ["pot-limit-omaha-crypto", "heads-up-poker-online", "usdc-poker"],
  },
  {
    slug: "private-poker-games-with-friends",
    title: "Private poker games with friends: share a link and play",
    description: "Set up a private online poker table, send a link or code to friends, and play Hold'em or Omaha for USDC or free chips.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Create a table",
        p: [`In the [lobby](/), choose Create table. Pick the game, stakes and seats, for real USDC or free chips. You get a six-character code and a link.`],
      },
      {
        h: "Invite people",
        p: [
          `Send the link in any chat. Friends open it, sign in and sit down. Or they can type the code into the lobby. Private tables don't show in the public list.`,
        ],
      },
      {
        h: "Settling up",
        p: [
          `No spreadsheets or payment apps at the end of the night. Each player's stack goes back to their own wallet when they leave. No rake on private games either.`,
        ],
      },
      {
        h: "Good to know",
        p: [
          `You can keep up to three private tables and delete the ones you're done with from the lobby. A table that sits empty for a day frees its code. Everyone playing must be 18+.`,
        ],
      },
    ],
    faq: [
      { q: "How do friends join my private table?", a: "Send them the link, or have them enter the six-character code in the lobby." },
      { q: "Can private games use free chips?", a: "Yes. Choose free chips when you create the table." },
    ],
    related: ["free-online-poker", "heads-up-poker-online", "anonymous-online-poker"],
  },
  {
    slug: "free-online-poker",
    title: "Free online poker in your browser",
    description: "Play free Hold'em and Omaha in the browser with no download. Claim 1,000 free chips a day and play real opponents.",
    updated: "2026-12-22",
    sections: [
      {
        h: "No download, no deposit",
        p: [
          `[rankedbet.com](/) runs in any modern browser on desktop or phone. Switch the lobby to Free, sign in, and you can sit at a free table straight away.`,
        ],
      },
      {
        h: "Daily free chips",
        p: [
          `Claim 1,000 free chips every day on the [rewards page](/rewards). Free chips have no cash value and can't be withdrawn. They're for practice and fun.`,
        ],
      },
      {
        h: "What you can play",
        p: [
          `Free No-Limit Hold'em, 6-max and heads-up, and free Pot-Limit Omaha. You still earn XP and climb levels and rank badges, and your results show on the [leaderboard](/leaderboard).`,
        ],
      },
      {
        h: "Moving to real money",
        p: [`When you're ready, switch the lobby to Cash. Tables start at $0.01/$0.02, and there's no rake.`],
      },
    ],
    faq: [
      { q: "Is the free poker really free?", a: "Yes. Free tables use play chips. Claim 1,000 a day; they have no cash value." },
      { q: "Do I need to download anything?", a: "No. It runs in your browser on desktop and mobile." },
    ],
    related: ["pot-limit-omaha-crypto", "private-poker-games-with-friends", "texas-holdem-crypto"],
  },
  {
    slug: "fast-poker-withdrawals",
    title: "Fast poker withdrawals: cash out in seconds",
    description: "How cash-outs work on rankedbet.com: your stack returns to your wallet when you leave, and withdrawals are Solana transfers with no fee.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Leaving a table",
        p: [
          `When you stand up, your stack goes back to your own wallet in a single Solana transaction. It usually lands within seconds. There's no pending period and no request queue.`,
        ],
      },
      {
        h: "Withdrawing from your wallet",
        p: [
          `From the [wallet page](/wallet), send USDC to any Solana address: an exchange deposit address or another wallet. Minimum $1, up to five withdrawals a day. We pay the network fee.`,
        ],
      },
      {
        h: "Why it's quick",
        p: [
          `Traditional sites hold your balance and approve withdrawals by hand, often after asking for documents. Here the money is already in your wallet, so withdrawing is just a transfer you sign.`,
        ],
      },
    ],
    faq: [
      { q: "How long do withdrawals take?", a: "A few seconds once signed. They're Solana transfers." },
      { q: "Is there a withdrawal fee?", a: "No fee from us, and we pay the network fee. Minimum $1." },
    ],
    related: ["self-custody-poker", "no-kyc-poker", "solana-poker"],
  },
  {
    slug: "how-rake-costs-you",
    title: "How rake eats your poker bankroll",
    description: "Worked numbers on how much rake costs at small stakes, and why a 0% rake game can turn a break-even player into a winner.",
    updated: "2026-12-22",
    sections: [
      {
        h: "A typical rake structure",
        p: [
          `Many online rooms take 5% of each pot that sees a flop, capped at a few big blinds. At micro stakes the cap rarely kicks in, so you pay the full percentage.`,
        ],
      },
      {
        h: "The math",
        p: [
          `Say an average pot at $0.05/$0.10 is $3, and you play 600 hands in a session. If half of those hands see a flop and you're in a quarter of the pots, that's around 75 pots. Every pot pays rake whoever wins it, so across the table the house collects about $0.15 per pot. Over a month of regular play, the rake you personally contribute can reach several hundred big blinds.`,
          `Put another way, many solid micro-stakes players win 3 to 6 big blinds per 100 hands before rake and pay 5 to 10 per 100 in rake.`,
        ],
      },
      {
        h: "Rakeback isn't the same",
        p: [`Rakeback returns part of what was taken. 0% rake means nothing is taken. On [rankedbet.com](/) every pot goes to the winner in full.`],
      },
    ],
    faq: [
      { q: "How much rake do sites usually take?", a: "Commonly 3% to 5% of each pot, with a cap per hand." },
      { q: "Is 0% rake better than rakeback?", a: "Yes. Rakeback returns part of the rake; 0% rake takes none." },
    ],
    related: ["no-rake-poker", "usdc-bankroll-management", "texas-holdem-crypto"],
  },
  {
    slug: "self-custody-poker",
    title: "Self-custody poker: keep your money in your own wallet",
    description: "Self-custody means you control your funds. How rankedbet.com keeps your USDC in your own wallet between hands.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Custodial vs self-custody",
        p: [
          `On a custodial site you deposit and the site holds your money. If it freezes your account or shuts down, your balance goes with it. With self-custody, funds sit in a wallet that you control.`,
        ],
      },
      {
        h: "How it works here",
        p: [
          `Signing in to [rankedbet.com](/) creates a Solana wallet tied to your login. Your USDC stays there until you sit at a table. Only the amount you buy in for goes to the table, and it comes back when you leave.`,
          `You can withdraw any time to any Solana address.`,
        ],
      },
      {
        h: "What we can't do",
        p: [`We can't spend from your wallet. Every transfer out of it, including buy-ins, needs your signature.`],
      },
    ],
    faq: [
      { q: "Where is my money when I'm not playing?", a: "In your own Solana wallet." },
      { q: "Can the site move funds from my wallet?", a: "No. Transfers out of your wallet need your signature." },
    ],
    related: ["fast-poker-withdrawals", "onchain-poker-explained", "no-kyc-poker"],
  },
  {
    slug: "heads-up-poker-online",
    title: "Heads-up poker online: one-on-one Hold'em and Omaha",
    description: "Play heads-up poker online for USDC or free chips. How heads-up differs from 6-max, and where to find a game.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Why heads-up",
        p: [
          `Two players, every hand. You're in the blinds every orbit, ranges are wide, and aggression wins. It's the fastest way to see a lot of hands and find out where your game is weak.`,
        ],
      },
      {
        h: "Key adjustments",
        p: [
          `Play far more hands than at a full table, especially on the button, which is also the small blind heads-up. Defend your big blind wide. Bet often with the betting lead.`,
        ],
      },
      {
        h: "Where to play",
        p: [
          `The [lobby](/) has heads-up NLH at $0.02/$0.05 and $0.10/$0.25, heads-up PLO, and free heads-up tables. Want to play a specific friend? Make a [private table](/learn/private-poker-games-with-friends) with two seats.`,
        ],
      },
    ],
    faq: [
      { q: "Who posts the small blind heads-up?", a: "The button posts the small blind and acts first before the flop." },
      { q: "Can I play heads-up against a friend?", a: "Yes. Create a private two-seat table and send them the link." },
    ],
    related: ["texas-holdem-crypto", "private-poker-games-with-friends", "pot-limit-omaha-crypto"],
  },
  {
    slug: "bitcoin-vs-stablecoin-poker",
    title: "Bitcoin poker vs stablecoin poker",
    description: "Why playing in a stablecoin like USDC beats playing in Bitcoin for most players: steady stakes, clear results, easier bankroll management.",
    updated: "2026-12-22",
    sections: [
      {
        h: "The volatility problem",
        p: [
          `If your bankroll is in Bitcoin, your results depend on the price as much as on your play. A good month at the tables can still lose money in dollars.`,
        ],
      },
      {
        h: "Stablecoins fix the unit",
        p: [
          `USDC tracks the dollar. A $1/$2 game stays a $1/$2 game. You can tell whether you're winning, set stop-losses that mean something, and plan withdrawals.`,
        ],
      },
      {
        h: "Holding BTC anyway?",
        p: [
          `You can still play. The deposit flow on [rankedbet.com](/) can take tokens from other chains and deliver USDC, and you can buy BTC again when you withdraw if you want the exposure.`,
        ],
      },
    ],
    faq: [
      { q: "Can I deposit Bitcoin?", a: "The deposit flow can swap tokens from other chains into USDC on Solana." },
      { q: "Why don't tables use BTC?", a: "USDC keeps stakes and results in steady dollars." },
    ],
    related: ["usdc-poker", "usdc-bankroll-management", "poker-with-card-or-crypto"],
  },
  {
    slug: "usdc-bankroll-management",
    title: "Bankroll management for USDC poker",
    description: "Simple bankroll rules for crypto poker in USDC: how many buy-ins you need, when to move up or down, and how to track results.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Buy-in rules of thumb",
        p: [
          `For No-Limit Hold'em cash games, keep 20 to 30 full buy-ins for your stake. For Pot-Limit Omaha, which swings more, 40 to 50. At $0.05/$0.10 a full buy-in is $10, so a $250 roll suits NLH there.`,
        ],
      },
      {
        h: "Moving up and down",
        p: [
          `Take a shot at the next stake when you have the buy-ins for it, and move back down if you lose a set number, say five buy-ins at the higher level. Decide the number before you sit down.`,
        ],
      },
      {
        h: "Track it",
        p: [
          `Your profile on [rankedbet.com](/) shows a profit and loss chart and recent hands with your hole cards. Because the tables use USDC, the numbers are in plain dollars. With no rake, what you see is what you won.`,
        ],
      },
      {
        h: "Keep the roll separate",
        p: [
          `Keep your poker bankroll apart from money you need. Play only with what you can afford to lose, and use the [responsible gaming](/terms#responsible-gaming) tools if you need a break.`,
        ],
      },
    ],
    faq: [
      { q: "How many buy-ins do I need for NLH?", a: "A common rule is 20 to 30 buy-ins for the stake you play." },
      { q: "And for PLO?", a: "PLO swings more; 40 to 50 buy-ins is a common guideline." },
    ],
    related: ["how-rake-costs-you", "usdc-poker", "bitcoin-vs-stablecoin-poker"],
  },
  {
    slug: "multi-table-poker",
    title: "Multi-table poker online: play several tables at once",
    description: "How to multi-table on rankedbet.com: grid or tabbed view, turn alerts, and tips for playing more hands without losing focus.",
    updated: "2026-12-22",
    sections: [
      {
        h: "Two layouts",
        p: [
          `Open multi-table from any table. Grid view fits every table on screen. Single view shows one table at a time with tabs, and can jump to whichever table needs you. Play one table switches back to a single table and keeps the rest saved.`,
        ],
      },
      {
        h: "Stay ahead of the clock",
        p: [`Tables where it's your turn glow, and pre-action buttons let you set check/fold or call any before the action reaches you.`],
      },
      {
        h: "Tips",
        p: [
          `Start with two tables at a stake you know well. Add more only when your decisions stay as good as at one table. With 0% rake on [rankedbet.com](/), more hands don't mean more fees.`,
        ],
      },
    ],
    faq: [
      { q: "How many tables can I play?", a: "As many as you can follow; the grid resizes to fit them all." },
      { q: "Can I go back to one table?", a: "Yes. Use Play one table or the expand button on any tile; your other tables stay saved." },
    ],
    related: ["texas-holdem-crypto", "usdc-bankroll-management", "heads-up-poker-online"],
  },
];

export const articleBySlug = (slug: string) => ARTICLES.find((a) => a.slug === slug);
