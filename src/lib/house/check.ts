/** Re-does a finished round in the player's browser, without trusting the server. */
import { sha256, sha256Text } from "../poker/fairCheck";
import { shoe } from "./blackjack";
import { ROLLS, caseById, prizeOf, tierOf } from "./cases";
import type { HouseRound } from "./rounds";

/** Numbers from a seed: the j-th is the first 6 bytes of sha256("seed:j"), redrawn if it would favour low results. */
function numbers(seed: string) {
  let counter = 0;
  return async (max: number) => {
    const limit = Math.floor(2 ** 48 / max) * max;
    for (;;) {
      const h = await sha256(`${seed}:${counter++}`);
      const n = h[0] * 2 ** 40 + h[1] * 2 ** 32 + h[2] * 2 ** 24 + h[3] * 2 ** 16 + h[4] * 2 ** 8 + h[5];
      if (n < limit) return n % max;
    }
  };
}

/** `sent` is what this browser was shown and chose before the round, when it was this browser that played it. */
export async function checkRound(r: HouseRound, sent?: { hash: string; clientSeed: string }): Promise<boolean> {
  if ((await sha256Text(r.fair.serverSeed)) !== r.fair.hash) return false;
  if (sent && (sent.hash !== r.fair.hash || sent.clientSeed !== r.fair.clientSeed)) return false;
  const next = numbers(await sha256Text(`${r.fair.serverSeed}:${r.fair.clientSeed}`));
  if (r.opened) {
    const c = caseById(r.opened.case);
    const roll = await next(ROLLS);
    return !!c && roll === r.opened.roll && tierOf(c, roll) === r.opened.tier && prizeOf(c, r.opened.tier) === r.payout;
  }
  if (r.blackjack) {
    const deck = shoe();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = await next(i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    // the first four cards are fixed; every other card on the table must be the next ones off the shoe
    const b = r.blackjack;
    const seen = [...b.hands.flatMap((h) => h.cards), ...b.dealer].sort().join();
    return b.dealer[0] === deck[1] && b.dealer[1] === deck[3] && b.hands[0].cards[0] === deck[0] && seen === deck.slice(0, b.pos).sort().join();
  }
  return false;
}
