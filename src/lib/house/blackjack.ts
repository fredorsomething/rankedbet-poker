/**
 * Blackjack rules, with no randomness and no server code: used by the server to play and by the browser to check.
 * Six decks, shuffled fresh every hand. Dealer stands on all 17s and checks for blackjack. Blackjack pays 3 to 2.
 * Double any first two cards, also after a split. Split equal values up to four hands; split aces get one card each.
 */
import { CHIP } from "../config";

export const DECKS = 6;
export const MIN_BET = 10 * CHIP;
export const MAX_BET = 10_000 * CHIP;
const MAX_HANDS = 4;

export type BjAction = "hit" | "stand" | "double" | "split";
export type BjResult = "blackjack" | "win" | "push" | "lose" | "bust";
export type BjHand = { cards: string[]; bet: number; done: boolean; result: BjResult | null };
export type BjState = { hands: BjHand[]; dealer: string[]; turn: number; pos: number; over: boolean };
/** What the player may see: the dealer's second card stays "??" until the hand is over. */
export type BjView = BjState & { actions: BjAction[] };

/** Six decks in a fixed order, before shuffling. */
export function shoe(): string[] {
  const d: string[] = [];
  for (let n = 0; n < DECKS; n++) for (const s of "shdc") for (const r of "23456789TJQKA") d.push(r + s);
  return d;
}

const value = (c: string) => (c[0] === "A" ? 11 : "TJQK".includes(c[0]) ? 10 : Number(c[0]));

/** Best total, and whether an ace is counted as 11. Hidden cards are skipped. */
export function total(cards: string[]): { n: number; soft: boolean } {
  let n = 0;
  let aces = 0;
  for (const c of cards) {
    if (c === "??") continue;
    n += value(c);
    if (c[0] === "A") aces++;
  }
  while (n > 21 && aces > 0) {
    n -= 10;
    aces--;
  }
  return { n, soft: aces > 0 };
}
const natural = (cards: string[]) => cards.length === 2 && total(cards).n === 21;

export function dealBj(deck: string[], bet: number): BjState {
  const s: BjState = { hands: [{ cards: [deck[0], deck[2]], bet, done: false, result: null }], dealer: [deck[1], deck[3]], turn: 0, pos: 4, over: false };
  if (natural(s.hands[0].cards) || natural(s.dealer)) finish(s, deck);
  return s;
}

export function bjActions(s: BjState): BjAction[] {
  if (s.over) return [];
  const h = s.hands[s.turn];
  const out: BjAction[] = ["hit", "stand"];
  if (h.cards.length === 2) {
    out.push("double");
    if (value(h.cards[0]) === value(h.cards[1]) && s.hands.length < MAX_HANDS) out.push("split");
  }
  return out;
}

/** Plays one action, changing `s`. Doubling and splitting cost one more bet, which the caller must have taken. */
export function actBj(s: BjState, deck: string[], a: BjAction) {
  if (!bjActions(s).includes(a)) throw new Error("You can't do that now");
  const h = s.hands[s.turn];
  const draw = () => deck[s.pos++];
  if (a === "hit") h.cards.push(draw());
  else if (a === "stand") h.done = true;
  else if (a === "double") {
    h.bet *= 2;
    h.cards.push(draw());
    h.done = true;
  } else {
    const aces = h.cards[0][0] === "A";
    const second: BjHand = { cards: [h.cards.pop()!], bet: h.bet, done: false, result: null };
    h.cards.push(draw());
    second.cards.push(draw());
    if (aces) h.done = second.done = true;
    s.hands.splice(s.turn + 1, 0, second);
  }
  for (const x of s.hands) if (total(x.cards).n >= 21) x.done = true;
  while (s.turn < s.hands.length && s.hands[s.turn].done) s.turn++;
  if (s.turn >= s.hands.length) finish(s, deck);
}

function finish(s: BjState, deck: string[]) {
  const dealerNatural = natural(s.dealer);
  const playerNatural = s.hands.length === 1 && natural(s.hands[0].cards);
  // the dealer only draws if there's still a hand to beat
  if (!dealerNatural && !playerNatural && s.hands.some((h) => total(h.cards).n <= 21)) while (total(s.dealer).n < 17) s.dealer.push(deck[s.pos++]);
  const d = total(s.dealer).n;
  for (const h of s.hands) {
    const p = total(h.cards).n;
    h.done = true;
    if (playerNatural) h.result = dealerNatural ? "push" : "blackjack";
    else if (p > 21) h.result = "bust";
    else if (dealerNatural) h.result = "lose";
    else h.result = d > 21 || p > d ? "win" : p === d ? "push" : "lose";
  }
  s.turn = s.hands.length;
  s.over = true;
}

/** Chips handed back at the end, stakes included. Half chips round up, in the player's favour. */
export function bjPayout(s: BjState): number {
  const pays: Record<BjResult, number> = { blackjack: 2.5, win: 2, push: 1, lose: 0, bust: 0 };
  return s.hands.reduce((a, h) => a + Math.ceil((h.bet * pays[h.result ?? "lose"]) / CHIP) * CHIP, 0);
}
export const bjStaked = (s: BjState) => s.hands.reduce((a, h) => a + h.bet, 0);

export const bjView = (s: BjState): BjView => ({ ...s, dealer: s.over ? s.dealer : [s.dealer[0], "??"], actions: bjActions(s) });
