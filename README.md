# rankedbet.com

The full source code of [rankedbet.com](https://rankedbet.com): No-Limit Hold'em and Pot-Limit Omaha on Solana, for USDC or free chips. No KYC, no rake, and no custody of idle funds: a player's
money sits in their own Privy embedded wallet and only moves into the table escrow while they are seated.

## How money moves

| Step | What happens |
| --- | --- |
| **Deposit** | The **Deposit** button opens [Glide](https://paywithglide.xyz) (`@paywithglide/glide-react`, app id `rankedbet`): pay with a card, an exchange, or almost any token on any chain, and it settles as **USDC on Solana straight into the player's Privy embedded wallet** (`recipient` = their wallet, `currencyId` = `solana:101/token:EPjF…Dt1v`). Players can also send Solana USDC to their address directly. |
| **Buy-in** | The server builds a USDC transfer *wallet → escrow* with the **escrow as fee payer**. The player signs it with their embedded wallet; the server checks the message is byte-for-byte what it built, co-signs and broadcasts. Players never need SOL. |
| **Play** | Chips are tracked in Postgres. All 52 cards are sealed (hashed one by one) before dealing and players' random numbers decide which are dealt; only shown cards are unsealed (`src/lib/poker/fair.ts`, `/fairness`). Never publish `hands.seed`: it reveals folded cards. |
| **Cash out** | Leaving a table (or getting auto-removed after idling or disconnecting) queues a payout *escrow → player wallet*. The tx signature is stored **before** broadcast, so a crash can never double-pay or lose a payout: `reconcile()` settles anything in limbo once its blockhash expires. |
| **Earn (opt-in)** | One switch on `/wallet`. Idle USDC is deposited into **Kamino Lend**'s main-market USDC reserve with `deposit_reserve_liquidity`, which mints kUSDC straight into the player's own wallet (no obligation account, no lock-up). The kUSDC exchange rate rises as borrowers pay interest; the APY shown is computed live from the reserve's on-chain rate curve. While it's on, idle USDC (≥ $1) is swept in automatically (never on a table page), and **buy-ins and withdrawals redeem the shortfall in the same transaction**, so the player never has to "unstake" first. Same gasless pattern: the escrow pays fees and the kUSDC account's rent. |
| **Withdraw** | Same gasless pattern: player signs *wallet → any address*, the escrow pays the fee. Users can also export their private key at any time. |

`/fairness` shows proof of reserves: escrow USDC balance vs. chips in play plus pending payouts.

## Provably fair

- `src/lib/poker/fair.ts` seals the deck and deals; `src/lib/poker/fairCheck.ts` is the check that runs in the player's browser.
- Check any finished hand at [rankedbet.com/fairness](https://rankedbet.com/fairness), which also links the exact commit the site was built from.
- `npx tsx scripts/fair.ts` plays hundreds of hands and checks every deal, including tampered ones.

## Stack

- Next.js 16 (App Router), Tailwind v4
- Privy: auth, embedded Solana wallets, server wallet for the escrow
- Glide: deposits and conversion from any chain/token/card into Solana USDC
- Postgres (Neon). Table state is a JSONB row updated under `SELECT … FOR UPDATE`; clients poll once a second.
  Timeouts and new hands are advanced lazily on read (`tick()`), so nothing depends on a background worker.
- `@solana/web3.js` + SPL token for transactions

## Code map

- `src/lib/poker/engine.ts`: pure Hold'em and Omaha state machine (blinds, side pots, all-ins, timeouts, sit-out, leave)
- `src/lib/poker/evaluator.ts`: 7-card hand evaluator
- `src/lib/game.ts`: DB-locked table operations, stats/XP/badges
- `src/lib/payments.ts`: buy-ins, payouts, withdrawals, reconciliation, reserves
- `src/lib/earn.ts`: Kamino reserve reader (byte offsets match klend-sdk 14.1), APY, deposit/redeem instructions, auto-redeem for buy-ins
- `src/lib/solana.ts`: escrow signer (Privy server wallet or local key) and transaction builders
- `src/lib/progression.ts`: levels, Minecraft-style ranks, badges, daily rewards

## Develop

```bash
cp .env.example .env.local   # fill in Privy + DATABASE_URL
npm install
npm run dev
npx tsx scripts/sim.ts       # randomized engine fuzz test (chip conservation)
```

The schema is created automatically on first request.

## Operating notes

- **Fund the escrow with a little SOL.** It pays every network fee and creates token accounts for new players
  (~0.002 SOL the first time a wallet receives USDC). Its address is on `/fairness`.
- Use a dedicated RPC (`SOLANA_RPC_URL`) for production; the public endpoint is heavily rate limited.
- Earn self-test: `GET /api/cron?selftest=earn&part=roundtrip` with `Authorization: Bearer $CRON_SECRET` reads the
  Kamino reserve and simulates (never sends) a deposit + redeem. Set `EARN_DISABLED=1` to hide Earn.
- Enable the login methods you want in the Privy dashboard. Card and cross-chain deposits are handled by Glide, so Privy's funding methods can stay off.

## License

[AGPL-3.0](LICENSE): you can use, change and share this code, but if you run a changed version as a service you must publish your changes too.
The rankedbet.com name, logo and artwork are not covered by the license.

Found a security problem? See [SECURITY.md](SECURITY.md).
