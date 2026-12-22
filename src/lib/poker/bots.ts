/**
 * Computer players for the free-chip tables. A bot only ever gets what a player in its seat would
 * see: its own cards, the board, the bets and the stacks. Never the deck, the seed or anyone else's
 * hole cards.
 *
 *   noob:   judges its hand by feel, calls too much, bets at random, sometimes shoves
 *   pro:    simulated equity against sensible ranges, pot odds, value bets and a few bluffs
 *   hacker: for every option (fold, call, each raise size) works out the expected chips won,
 *           against opponents who bet and defend at the break-even frequencies for the bet size,
 *           and takes the best one. Bluffs are mixed in at the balanced rate.
 */
import type { Action } from "./engine";
import type { BotLevel } from "./botIds";

/** How long a bot "thinks" before acting, in ms. */
export function thinkMs(level: BotLevel) {
  const [lo, hi] = level === "noob" ? [900, 2600] : level === "pro" ? [1100, 2800] : [700, 1500];
  return lo + Math.floor(Math.random() * (hi - lo));
}

export type Opp = { stack: number; bet: number; allIn: boolean; /** bet or raised on this street */ aggressor: boolean };

/** Everything a bot is allowed to know when it's its turn. */
export type BotView = {
  game: "nlh" | "plo";
  street: "preflop" | "flop" | "turn" | "river";
  hole: string[];
  board: string[];
  bb: number;
  unit: number;
  /** chips in the middle this bot can win (bets it can't cover are left out) */
  pot: number;
  toCall: number;
  canCheck: boolean;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
  currentBet: number;
  myBet: number;
  stack: number;
  opps: Opp[]; // players still in the hand
};

export type BotMove = { action: Action; amount: number };
type Game = BotView["game"];

/* ------------------------------- fast hand scoring ------------------------------- */

const R = "23456789TJQKA";
const S = "shdc";
/** A card as a number: rank (0..12) * 4 + suit. */
const num = (c: string) => R.indexOf(c[0]) * 4 + S.indexOf(c[1]);

const cnt = new Uint8Array(13);
const sCnt = new Uint8Array(4);
const sMask = new Uint16Array(4);
const BASE = 13 ** 5;

function straightHigh(mask: number) {
  for (let h = 12; h >= 4; h--) if (((mask >> (h - 4)) & 31) === 31) return h;
  return (mask & 0x100f) === 0x100f ? 3 : -1; // A-2-3-4-5
}
/** `n` highest ranks in `mask` as base-13 digits. */
function top(mask: number, n: number) {
  let v = 0;
  for (let r = 12; r >= 0 && n > 0; r--)
    if (mask & (1 << r)) {
      v = v * 13 + r;
      n--;
    }
  return v;
}

/** Score of the best five cards among the first `n` (5 to 7) of `c`. Higher wins, equal ties. */
export function score(c: ArrayLike<number>, n: number): number {
  cnt.fill(0);
  sCnt.fill(0);
  sMask.fill(0);
  let mask = 0;
  for (let i = 0; i < n; i++) {
    const r = c[i] >> 2;
    const s = c[i] & 3;
    cnt[r]++;
    sCnt[s]++;
    sMask[s] |= 1 << r;
    mask |= 1 << r;
  }
  let flush = -1;
  for (let s = 0; s < 4; s++) if (sCnt[s] >= 5) flush = s;
  if (flush >= 0) {
    const h = straightHigh(sMask[flush]);
    if (h >= 0) return 8 * BASE + h;
  }
  let quad = -1;
  let trip = -1;
  let p1 = -1;
  let p2 = -1;
  for (let r = 12; r >= 0; r--) {
    if (cnt[r] === 4) quad = r;
    else if (cnt[r] === 3 && trip < 0) trip = r;
    else if (cnt[r] >= 2) {
      if (p1 < 0) p1 = r;
      else if (p2 < 0) p2 = r;
    }
  }
  if (quad >= 0) return 7 * BASE + quad * 13 + top(mask & ~(1 << quad), 1);
  if (trip >= 0 && p1 >= 0) return 6 * BASE + trip * 13 + p1;
  if (flush >= 0) return 5 * BASE + top(sMask[flush], 5);
  const st = straightHigh(mask);
  if (st >= 0) return 4 * BASE + st;
  if (trip >= 0) return 3 * BASE + trip * 169 + top(mask & ~(1 << trip), 2);
  if (p2 >= 0) return 2 * BASE + (p1 * 13 + p2) * 13 + top(mask & ~(1 << p1) & ~(1 << p2), 1);
  if (p1 >= 0) return BASE + p1 * 2197 + top(mask & ~(1 << p1), 3);
  return top(mask, 5);
}

const buf = new Uint8Array(7);
/** Best hand on a board of 3 to 5 cards, by the game's rules (Omaha: two from the hand, three from the board). */
export function best(game: Game, hole: ArrayLike<number>, board: ArrayLike<number>, nb: number): number {
  if (game === "nlh") {
    buf[0] = hole[0];
    buf[1] = hole[1];
    for (let i = 0; i < nb; i++) buf[2 + i] = board[i];
    return score(buf, 2 + nb);
  }
  let hi = -1;
  for (let a = 0; a < 3; a++)
    for (let b = a + 1; b < 4; b++) {
      buf[0] = hole[a];
      buf[1] = hole[b];
      for (let x = 0; x < nb - 2; x++)
        for (let y = x + 1; y < nb - 1; y++)
          for (let z = y + 1; z < nb; z++) {
            buf[2] = board[x];
            buf[3] = board[y];
            buf[4] = board[z];
            const v = score(buf, 5);
            if (v > hi) hi = v;
          }
    }
  return hi;
}

/* ------------------------------------- ranges ------------------------------------- */

const rnd = Math.random;

/** Starting-hand strength for sorting: Chen's formula for Hold'em, the sum over the six pairs for Omaha. */
function startRank(h: number[]): number {
  if (h.length === 4) {
    let v = 0;
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 4; b++) v += startRank([h[a], h[b]]);
    return v;
  }
  const hi = Math.max(h[0] >> 2, h[1] >> 2);
  const lo = Math.min(h[0] >> 2, h[1] >> 2);
  const pts = hi === 12 ? 10 : hi === 11 ? 8 : hi === 10 ? 7 : hi === 9 ? 6 : (hi + 2) / 2;
  if (hi === lo) return Math.max(5, pts * 2) + hi * 0.01;
  const gap = hi - lo - 1;
  const suited = (h[0] & 3) === (h[1] & 3) ? 2 : 0;
  return pts + suited - (gap >= 4 ? 5 : gap === 3 ? 4 : gap) + (gap <= 1 && hi < 10 ? 1 : 0) + (hi + lo) * 0.01;
}

/** Hands an opponent could hold, strongest first. */
type Range = number[][];

/** Every starting hand (a large sample for Omaha) that doesn't use a known card, best first. */
function allHands(game: Game, dead: Uint8Array): Range {
  const out: { h: number[]; v: number }[] = [];
  if (game === "nlh") {
    for (let a = 1; a < 52; a++) if (!dead[a]) for (let b = 0; b < a; b++) if (!dead[b]) out.push({ h: [a, b], v: 0 });
  } else {
    while (out.length < 900) {
      const h: number[] = [];
      while (h.length < 4) {
        const c = Math.floor(rnd() * 52);
        if (!dead[c] && !h.includes(c)) h.push(c);
      }
      out.push({ h, v: 0 });
    }
  }
  for (const x of out) x.v = startRank(x.h);
  return out.sort((a, b) => b.v - a.v).map((x) => x.h);
}

/** Re-sort a range by how strong each hand is on the current board. */
const byBoard = (game: Game, r: Range, board: number[]): Range =>
  r
    .map((h) => ({ h, v: best(game, h, board, board.length) }))
    .sort((a, b) => b.v - a.v)
    .map((x) => x.h);

/**
 * What someone who bet `size` (as a share of the pot) holds: the top of their range for value, plus
 * bluffs from the bottom in the balanced proportion, size / (1 + 2·size) of all their bets.
 */
function bettingRange(r: Range, size: number): Range {
  const value = Math.max(1, Math.round((r.length * 0.45) / (1 + size * 0.8)));
  const bluffs = Math.round((value * size) / (1 + size));
  return [...r.slice(0, value), ...r.slice(Math.max(value, r.length - bluffs))];
}

/* ----------------------------------- simulation ----------------------------------- */

type Sample = { won: boolean; share: number };

/**
 * Deal the unknown cards `n` times. For each deal, `each` gets the bot's score, every opponent's
 * score and where that opponent's hand sits in their range (0 = best, 1 = worst).
 */
function simulate(
  v: BotView,
  hole: number[],
  board: number[],
  ranges: Range[],
  n: number,
  each: (mine: number, theirs: Float64Array, place: Float64Array) => void,
) {
  const used = new Uint8Array(52);
  const full = new Uint8Array(5);
  const theirs = new Float64Array(ranges.length);
  const place = new Float64Array(ranges.length);
  for (let s = 0; s < n; s++) {
    used.fill(0);
    for (const c of hole) used[c] = 1;
    for (const c of board) used[c] = 1;
    const hands: number[][] = [];
    let ok = true;
    for (let o = 0; o < ranges.length && ok; o++) {
      const r = ranges[o];
      ok = false;
      for (let t = 0; t < 40; t++) {
        const k = Math.floor(rnd() * r.length);
        if (r[k].some((c) => used[c])) continue;
        for (const c of r[k]) used[c] = 1;
        hands.push(r[k]);
        place[o] = k / r.length;
        ok = true;
        break;
      }
    }
    if (!ok) continue; // the ranges collided; deal again
    for (let i = 0; i < 5; i++) {
      if (i < board.length) full[i] = board[i];
      else {
        let c = Math.floor(rnd() * 52);
        while (used[c]) c = Math.floor(rnd() * 52);
        used[c] = 1;
        full[i] = c;
      }
    }
    for (let o = 0; o < hands.length; o++) theirs[o] = best(v.game, hands[o], full, 5);
    each(best(v.game, hole, full, 5), theirs, place);
  }
}

/** The bot's share of the pot against the opponents `inn` accepts: 1 win, 0 loss, split on ties. */
function shareOf(mine: number, theirs: Float64Array, inn: (o: number) => boolean): Sample {
  let ties = 0;
  for (let o = 0; o < theirs.length; o++) {
    if (!inn(o)) continue;
    if (theirs[o] > mine) return { won: false, share: 0 };
    if (theirs[o] === mine) ties++;
  }
  return { won: true, share: 1 / (ties + 1) };
}

const everyone = () => true;
function equity(v: BotView, hole: number[], board: number[], ranges: Range[], n: number) {
  let sum = 0;
  let deals = 0;
  simulate(v, hole, board, ranges, n, (mine, theirs) => {
    sum += shareOf(mine, theirs, everyone).share;
    deals++;
  });
  return deals ? sum / deals : 0;
}

/* ------------------------------------ decisions ------------------------------------ */

const passive = (v: BotView): BotMove => ({ action: v.canCheck ? "check" : "fold", amount: 0 });
const call = (v: BotView): BotMove => ({ action: v.canCheck ? "check" : "call", amount: 0 });

/** The nearest legal raise total to `to`. */
const legalTo = (v: BotView, to: number) => {
  const t = Math.max(v.minRaiseTo, Math.min(v.maxRaiseTo, Math.round(to / v.unit) * v.unit));
  // a raise that commits nearly the whole stack may as well be all of it
  return t - v.myBet > v.stack * 0.75 ? v.maxRaiseTo : t;
};
const raiseTo = (v: BotView, to: number): BotMove => (v.canRaise ? { action: "raise", amount: legalTo(v, to) } : call(v));
/** Total bet for a raise of `frac` of the pot, counting the call first. */
const sized = (v: BotView, frac: number) => v.currentBet + frac * (v.pot + v.toCall);

export function decide(level: BotLevel, v: BotView): BotMove {
  const hole = v.hole.map(num);
  const board = v.board.map(num);
  const dead = new Uint8Array(52);
  for (const c of [...hole, ...board]) dead[c] = 1;
  const any = allHands(v.game, dead);
  if (level === "noob") return noob(v, hole, board, any);
  if (level === "pro") return pro(v, hole, board, any);
  return hacker(v, hole, board, any);
}

function noob(v: BotView, hole: number[], board: number[], any: Range): BotMove {
  const e = equity(v, hole, board, [any], 80);
  const feel = e * 0.65 + rnd() * 0.45; // mostly vibes
  if (v.toCall > 0) {
    const big = v.toCall / Math.max(v.pot, v.bb);
    if (feel > 0.85 && rnd() < 0.35) return raiseTo(v, sized(v, 0.4 + rnd()));
    if (rnd() < 0.008) return raiseTo(v, v.maxRaiseTo); // "I had a feeling"
    return feel > (big > 0.6 ? 0.55 : 0.4) || v.toCall <= v.bb ? call(v) : passive(v);
  }
  if (feel > 0.68 && rnd() < 0.5) return raiseTo(v, sized(v, 0.2 + rnd()));
  return rnd() < 0.1 ? raiseTo(v, sized(v, 0.3 + rnd() * 0.7)) : passive(v);
}

/** How big the bet the bot faces is, as a share of the pot before it went in. */
const facedSize = (v: BotView) => Math.min(3, v.toCall / Math.max(v.pot - v.toCall, v.bb));

/** Opponents' ranges: raisers hold better hands than callers, bettors have value or a bluff. */
function readRanges(v: BotView, board: number[], any: Range): Range[] {
  const raised = v.currentBet / v.bb;
  if (v.street === "preflop") {
    const raiser = any.slice(0, Math.ceil(any.length * (raised > 12 ? 0.07 : raised > 5 ? 0.13 : 0.3)));
    const other = any.slice(0, Math.ceil(any.length * 0.75));
    return v.opps.map((o) => (o.aggressor ? raiser : other));
  }
  // the more each player has put in, the better the hands they've kept
  const each = (v.pot - v.toCall) / (v.opps.length + 1) / v.bb / (v.street === "flop" ? 1 : v.street === "turn" ? 2 : 4);
  const kept = each <= 1.3 ? 0.8 : each <= 4 ? 0.45 : each <= 12 ? 0.22 : 0.12;
  const saw = byBoard(v.game, any.slice(0, Math.ceil(any.length * kept)), board);
  const bettor = bettingRange(saw, facedSize(v));
  return v.opps.map((o) => (o.aggressor ? bettor : saw));
}

function pro(v: BotView, hole: number[], board: number[], any: Range): BotMove {
  const n = v.opps.length || 1;
  const fair = 1 / (n + 1);
  const e = equity(v, hole, board, readRanges(v, board, any), 500);
  const odds = v.toCall / (v.pot + v.toCall);
  const strong = Math.min(0.68, 1.35 * fair);
  if (v.street === "preflop" && v.currentBet <= v.bb) {
    if (e > 1.2 * fair) return raiseTo(v, v.bb * 3);
    return e > 1.02 * fair ? call(v) : passive(v);
  }
  if (v.toCall > 0) {
    if (e > strong && rnd() < 0.7) return raiseTo(v, sized(v, 0.8));
    if (e >= odds + 0.04) return call(v);
    return n === 1 && e > 0.25 && rnd() < 0.05 ? raiseTo(v, sized(v, 0.8)) : passive(v);
  }
  if (e > strong) return raiseTo(v, sized(v, 0.6 + rnd() * 0.2));
  if (e > 1.1 * fair && rnd() < 0.4) return raiseTo(v, sized(v, 0.35));
  return n === 1 && rnd() < 0.15 ? raiseTo(v, sized(v, 0.5)) : passive(v);
}

/** Share of starting hands worth opening with a raise, by number of opponents still in. */
const OPEN = [0.7, 0.7, 0.42, 0.3, 0.23, 0.18];

/** Before the flop: raise the best hands for the number of players, otherwise call only when the price is right. */
function hackerPreflop(v: BotView, hole: number[], any: Range): BotMove {
  const n = v.opps.length;
  const mine = startRank(hole);
  const place = any.filter((h) => startRank(h) > mine).length / any.length; // 0 = the best hand
  const bbs = v.currentBet / v.bb;
  const ranges = readRanges(v, [], any);
  if (bbs <= 1) {
    const limpers = v.opps.filter((o) => o.bet >= v.bb).length - (v.canCheck ? 0 : 1);
    if (place < OPEN[Math.min(n, 5)]) return raiseTo(v, v.bb * ((n === 1 ? 2.5 : 3) + Math.max(0, limpers)));
  } else {
    const again = (n === 1 ? 0.1 : 0.045) * (bbs > 14 ? 0.35 : bbs > 5 ? 0.6 : 1);
    if (place < again) return raiseTo(v, v.currentBet * 3 + Math.max(0, v.pot - v.currentBet - v.myBet) * 0.5);
  }
  if (v.canCheck) return passive(v);
  const e = equity(v, hole, [], ranges, v.game === "plo" ? 600 : 1500);
  // a weak hand rarely sees all five cards, so it only collects part of its equity
  const real = v.toCall >= v.stack ? 1 : place < 0.2 ? 0.9 : 0.65;
  return e * real * (v.pot + v.toCall) > v.toCall ? call(v) : passive(v);
}

/**
 * Expected value of every option from one set of simulated deals. Against a bet that costs the bot
 * x with P in the pot, opponents together fold about x / (x + P) of the time, the rate at which a
 * hopeless bluff breaks even; the better part of their range calls and goes to showdown.
 */
function hacker(v: BotView, hole: number[], board: number[], any: Range): BotMove {
  const n = v.opps.length;
  if (!n) return call(v);
  if (v.street === "preflop") return hackerPreflop(v, hole, any);
  const ranges = readRanges(v, board, any);
  const fracs = [0.33, 0.66, 1, 1.5];
  const sizes = v.canRaise ? [...new Set(fracs.map((f) => legalTo(v, sized(v, f))))] : [];
  if (v.canRaise && v.maxRaiseTo - v.myBet < 2.5 * (v.pot + v.toCall) && !sizes.includes(v.maxRaiseTo)) sizes.push(v.maxRaiseTo);

  const plans = sizes.map((to) => {
    const x = to - v.myBet;
    // people call a little more than theory says, more so with cards to come
    const folds = (x / (x + v.pot)) * (v.street === "river" ? 0.95 : 0.8);
    return { to, x, calls: 1 - Math.pow(folds, 1 / n), ev: 0, share: 0, called: 0 };
  });
  let share = 0;
  let deals = 0;
  simulate(v, hole, board, ranges, v.game === "plo" ? 700 : 2000, (mine, theirs, place) => {
    deals++;
    share += shareOf(mine, theirs, everyone).share;
    for (const p of plans) {
      let pot = v.pot + p.x;
      let callers = 0;
      const inn = (o: number) => v.opps[o].allIn || place[o] < p.calls;
      for (let o = 0; o < n; o++) {
        if (!inn(o)) continue;
        callers++;
        pot += Math.min(v.opps[o].stack, Math.max(0, p.to - v.opps[o].bet));
      }
      if (!callers) {
        p.ev += v.pot;
        continue;
      }
      const s = shareOf(mine, theirs, inn).share;
      p.called++;
      p.share += s;
      p.ev += s * pot - p.x;
    }
  });
  if (!deals) return passive(v);
  const e = share / deals;
  // more bets may follow, and people raise a bet with better hands than the balanced mix
  const real = v.toCall > 0 ? (v.myBet > 0 ? 0.7 : 0.88) : 0.95;
  const flat = e * real * (v.pot + v.toCall) - v.toCall; // call, or check when toCall is 0
  let pick: (typeof plans)[number] | null = null;
  for (const p of plans) {
    p.ev /= deals;
    if (p.ev > Math.max(flat, 0) && (!pick || p.ev > pick.ev)) pick = p;
  }
  if (pick) {
    const ahead = !pick.called || pick.share / pick.called > 0.95 / (n + 1);
    // behind when called, it's a bluff: only at the rate that leaves opponents nothing to exploit
    const b = pick.x / (v.pot + pick.x);
    if (ahead || rnd() < b * (v.toCall > 0 ? 0.3 : 0.7)) return raiseTo(v, pick.to);
  }
  return flat >= 0 ? call(v) : passive(v);
}
