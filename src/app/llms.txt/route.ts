import { ARTICLES } from "@/lib/articles";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";

/** A plain summary of the site for AI assistants and answer engines (llmstxt.org). */
export function GET() {
  const body = `# rankedbet.com

> Online poker on Solana. No-Limit Hold'em and Pot-Limit Omaha for USDC, or free chips. No KYC, 0% rake, and your money stays in your own wallet.

Key facts:
- No KYC: no ID, selfie or proof of address to play or withdraw.
- 0% rake on every cash table. No buy-in or withdrawal fees; the site pays Solana network fees.
- Balances are USDC in the player's own Solana wallet, created at sign-in. Buy-ins move to the table; stacks return to the wallet on leaving.
- Deposits: USDC on Solana, other tokens swapped to USDC, or a card purchase through a third-party provider (which may charge a fee or verify identity).
- Withdrawals: onchain USDC transfer to any Solana address, minimum $1, up to five per day.
- Games: NLH $0.01/$0.02 to $1/$2; PLO $0.02/$0.05 to $0.50/$1; 6-max and heads-up; private tables shared by link or code.
- Blackjack and Cases, for free chips only (no cash value). Case odds are listed, and every round can be checked.
- Free tables with 1,000 free chips a day. XP, levels, rank badges, leaderboards, global chat.
- Provably fair: all 52 cards are sealed with SHA-256 before the deal and players' random numbers decide which are dealt. Shown cards can be verified; folded cards stay private.
- 18+ only. Players must follow their local laws.

## Play
- [Lobby](${SITE_URL}/): all tables
- [Blackjack](${SITE_URL}/blackjack): free chips
- [Cases](${SITE_URL}/cases): free chips
- [Fairness](${SITE_URL}/fairness): verify any hand
- [Rewards](${SITE_URL}/rewards): daily free chips
- [Leaderboard](${SITE_URL}/leaderboard)

## Guides
${ARTICLES.map((a) => `- [${a.title}](${SITE_URL}/learn/${a.slug}): ${a.description}`).join("\n")}
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
