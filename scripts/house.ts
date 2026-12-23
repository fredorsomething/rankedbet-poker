// Plays blackjack with basic strategy and rolls cases, to check payouts and measure what the house keeps.
import { randomBytes } from "crypto";
import { actBj, bjActions, bjPayout, bjStaked, dealBj, shoe, total, type BjAction, type BjState } from "../src/lib/house/blackjack";
import { CASES, ROLLS, returnOf, tierOf } from "../src/lib/house/cases";
import { numberFromSeed, shuffleFromSeed } from "../src/lib/poker/cards";

const v = (c: string) => (c[0] === "A" ? 11 : "TJQK".includes(c[0]) ? 10 : Number(c[0]));
function basic(s: BjState): BjAction {
  const h = s.hands[s.turn].cards;
  const d = v(s.dealer[0]);
  const { n, soft } = total(h);
  const can = bjActions(s);
  const dbl = (or: BjAction): BjAction => (can.includes("double") ? "double" : or);
  if (can.includes("split")) {
    const p = v(h[0]);
    if (p === 11 || p === 8) return "split";
    if (p === 9 && d !== 7 && d < 10) return "split";
    if ((p === 2 || p === 3 || p === 7) && d <= 7) return "split";
    if (p === 6 && d <= 6) return "split";
    if (p === 4 && (d === 5 || d === 6)) return "split";
  }
  if (soft) {
    if (n >= 19) return "stand";
    if (n === 18) return d >= 3 && d <= 6 ? dbl("stand") : d <= 8 ? "stand" : "hit";
    if (n === 17) return d >= 3 && d <= 6 ? dbl("hit") : "hit";
    if (n >= 15) return d >= 4 && d <= 6 ? dbl("hit") : "hit";
    return d === 5 || d === 6 ? dbl("hit") : "hit";
  }
  if (n >= 17) return "stand";
  if (n >= 13) return d <= 6 ? "stand" : "hit";
  if (n === 12) return d >= 4 && d <= 6 ? "stand" : "hit";
  if (n === 11) return d <= 10 ? dbl("hit") : "hit";
  if (n === 10) return d <= 9 ? dbl("hit") : "hit";
  if (n === 9) return d >= 3 && d <= 6 ? dbl("hit") : "hit";
  return "hit";
}

const secs = Number(process.argv[2] || 40);
const BET = 100e6;
let hands = 0,
  net = 0,
  sq = 0,
  bad = 0,
  naturals = 0,
  most = 0;
const end = Date.now() + secs * 1000;
const deck = shoe();
let real = 0;
while (Date.now() < end) {
  // the site's own shuffle for one hand in 50; a fast shuffle for the rest, to get enough hands
  const own = hands % 50 === 0;
  let d = deck;
  if (own) {
    d = shuffleFromSeed(shoe(), randomBytes(32).toString("hex"));
    real++;
  } else
    for (let i = 0; i < 40; i++) {
      const j = i + Math.floor(Math.random() * (312 - i));
      [d[i], d[j]] = [d[j], d[i]];
    }
  const s = dealBj(d, BET);
  while (!s.over) actBj(s, d, basic(s));
  const out = bjPayout(s) - bjStaked(s);
  const cards = [...s.hands.flatMap((h) => h.cards), ...s.dealer];
  if (cards.length !== s.pos || cards.slice().sort().join() !== d.slice(0, s.pos).sort().join()) bad++;
  for (const h of s.hands) if (!h.result || total(h.cards).n > 21 !== (h.result === "bust")) bad++;
  const dt = total(s.dealer);
  if (s.hands.some((h) => h.result === "win" || h.result === "push") && dt.n < 17) bad++;
  if (s.hands[0].result === "blackjack") naturals++;
  most = Math.max(most, s.hands.length);
  hands++;
  net += out / BET;
  sq += (out / BET) ** 2;
}
const se = Math.sqrt(sq / hands) / Math.sqrt(hands);
console.log(`blackjack: ${hands} hands (${real} with the site's shuffle), player result ${((net / hands) * 100).toFixed(2)}% +/- ${(se * 100).toFixed(2)}%`);
console.log(`  naturals ${((naturals / hands) * 100).toFixed(2)}% (expected about 4.5%), most split hands ${most}, broken hands ${bad}`);
for (const c of CASES) {
  const w = c.prizes.reduce((a, [, x]) => a + x, 0);
  const hit = c.prizes.map(() => 0);
  const N = 60_000;
  for (let i = 0; i < N; i++) hit[tierOf(c, numberFromSeed(randomBytes(16).toString("hex"), ROLLS))]++;
  const chi = hit.reduce((a, x, i) => a + (x - (N * c.prizes[i][1]) / ROLLS) ** 2 / ((N * c.prizes[i][1]) / ROLLS), 0);
  console.log(
    `${c.name}: odds add up ${w === ROLLS}, pays back ${(returnOf(c) * 100).toFixed(2)}%, rolls match odds: chi2 ${chi.toFixed(1)} (5 df, under 20.5 is fine)`,
  );
}
process.exit(bad ? 1 : 0);
