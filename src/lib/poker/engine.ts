/**
 * No-limit Texas Hold'em and pot-limit Omaha engine. Pure state machine: every function mutates the
 * given state and records side effects (payouts, finished hands) in `fx`.
 * Amounts are integer micro-USDC (1_000_000 = $1).
 */
import { bestHand } from "./evaluator";
import { isBotId } from "./botIds";
import { finalDeck, rootOf, type FairRecord, type ShuffleLock } from "./fair";

export type SitoutReason = "timeout" | "disconnect" | "manual" | "broke";

export type Seat = {
  userId: string;
  username: string;
  avatar: string;
  level: number;
  wallet: string;
  status: "reserved" | "active" | "sitout";
  reservedUntil: number | null;
  leaving: boolean;
  stack: number;
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  acted: boolean;
  bet: number;
  contributed: number;
  hole: string[] | null;
  shown: boolean;
  lastAction: string | null;
  timeouts: number;
  lastSeen: number;
  sitoutSince: number | null;
  sitoutReason: SitoutReason | null;
  /** the player's sealed random number for the next shuffle that gets locked */
  nextHash?: string | null;
};

export type Phase = "waiting" | "preflop" | "flop" | "turn" | "river" | "complete";

export type Winner = { seat: number; userId: string; username: string; amount: number; hand: string | null };

export type TableState = {
  seats: (Seat | null)[];
  handNo: number;
  phase: Phase;
  button: number;
  sbSeat: number;
  bbSeat: number;
  board: string[];
  deck: string[];
  toAct: number | null;
  currentBet: number;
  minRaise: number;
  deadline: number | null;
  seed: string | null;
  seedHash: string | null;
  winners: Winner[];
  lastHand: { handNo: number; seedHash: string; board: string[]; winners: Winner[] } | null;
  log: string[];
  /** the next hand's sealed shuffle, and how this hand's was made (see fair.ts) */
  lock?: ShuffleLock | null;
  fair?: FairRecord | null;
  /** before a first hand: how long to wait for players' sealed numbers */
  collectUntil?: number | null;
  /** when the computer player to act will make its move (free tables) */
  botAt?: number | null;
};

export type TableConfig = {
  sb: number;
  bb: number;
  maxSeats: number;
  minBuyin: number;
  maxBuyin: number;
  actionMs: number;
  /** free-chip table: amounts are play chips, not USDC */
  chips?: boolean;
  /** smallest amount that changes hands (1 micro-USDC, or one whole play chip) */
  unit?: number;
  /** no-limit Hold'em (default) or pot-limit Omaha */
  game?: "nlh" | "plo";
};

/** Hole cards per player for the game. */
export const holeCount = (cfg: TableConfig) => (cfg.game === "plo" ? 4 : 2);

/** Pot limit: the most a player may raise to is the current bet plus the pot after their call. */
function potLimitTo(s: TableState, seat: Seat) {
  const pot = s.seats.reduce((a, x) => a + (x ? x.contributed : 0), 0);
  return s.currentBet + pot + (s.currentBet - seat.bet);
}

/** Highest legal raise-to for this seat: all-in, or the pot limit in Omaha. */
function maxRaiseTo(s: TableState, cfg: TableConfig, seat: Seat) {
  const allIn = seat.bet + seat.stack;
  return cfg.game === "plo" ? Math.min(allIn, potLimitTo(s, seat)) : allIn;
}

export type HandSummary = {
  handNo: number;
  seed: string;
  /** fingerprint of the sealed deck, published before the deal */
  seedHash: string;
  fair: FairRecord | null;
  board: string[];
  pot: number;
  showdown: boolean;
  players: {
    userId: string;
    contributed: number;
    won: number;
    category: number | null;
    handName: string | null;
    /** hole cards, kept for the player's own history; public only if shown at showdown */
    hole: string[] | null;
    shown: boolean;
    folded: boolean;
  }[];
};

export type Effects = {
  payouts: { userId: string; wallet: string; amount: number; reason: string }[];
  hands: HandSummary[];
};

export const newEffects = (): Effects => ({ payouts: [], hands: [] });

export const DISCONNECT_MS = 45_000;
export const SITOUT_KICK_MS = 5 * 60_000;
export const SHOWDOWN_MS = 6_000;
export const UNCONTESTED_MS = 3_000;
/** Longest wait for sealed numbers before a table's first hand, and for players to open them. */
export const COLLECT_MS = 2_000;
export const OPEN_MS = 4_000;

export function emptyState(maxSeats: number): TableState {
  return {
    seats: Array.from({ length: maxSeats }, () => null),
    handNo: 0,
    phase: "waiting",
    button: -1,
    sbSeat: -1,
    bbSeat: -1,
    board: [],
    deck: [],
    toAct: null,
    currentBet: 0,
    minRaise: 0,
    deadline: null,
    seed: null,
    seedHash: null,
    winners: [],
    lastHand: null,
    log: [],
  };
}

export function newSeat(p: { userId: string; username: string; avatar: string; level: number; wallet: string; now: number; reservedUntil: number }): Seat {
  return {
    userId: p.userId,
    username: p.username,
    avatar: p.avatar,
    level: p.level,
    wallet: p.wallet,
    status: "reserved",
    reservedUntil: p.reservedUntil,
    leaving: false,
    stack: 0,
    inHand: false,
    folded: false,
    allIn: false,
    acted: false,
    bet: 0,
    contributed: 0,
    hole: null,
    shown: false,
    lastAction: null,
    timeouts: 0,
    lastSeen: p.now,
    sitoutSince: null,
    sitoutReason: null,
  };
}

const isBetting = (p: Phase) => p === "preflop" || p === "flop" || p === "turn" || p === "river";

function log(s: TableState, msg: string) {
  s.log.push(msg);
  if (s.log.length > 30) s.log.splice(0, s.log.length - 30);
}

function nextIdx(s: TableState, from: number, pred: (seat: Seat, i: number) => boolean): number {
  const n = s.seats.length;
  for (let k = 1; k <= n; k++) {
    const i = (((from + k) % n) + n) % n;
    const seat = s.seats[i];
    if (seat && pred(seat, i)) return i;
  }
  return -1;
}

const fmt = (cfg: TableConfig, v: number) => (cfg.chips ? `${Math.round(v / 1e6).toLocaleString("en-US")} chips` : `$${(v / 1e6).toFixed(2)}`);

/** Remove a player from their seat, paying out whatever chips they have left. */
function removeSeat(s: TableState, i: number, fx: Effects, reason: string) {
  const seat = s.seats[i];
  if (!seat) return;
  if (seat.status !== "reserved" && seat.stack > 0) {
    fx.payouts.push({ userId: seat.userId, wallet: seat.wallet, amount: seat.stack, reason });
  }
  if (seat.status !== "reserved") log(s, `${seat.username} left the table`);
  s.seats[i] = null;
}

function eligibleForHand(seat: Seat, cfg: TableConfig) {
  return seat.status === "active" && !seat.leaving && seat.stack >= cfg.bb;
}

export function startHand(s: TableState, cfg: TableConfig, now: number, shuffle: ShuffleLock, fx: Effects): boolean {
  const players = s.seats.map((x, i) => (x && eligibleForHand(x, cfg) ? i : -1)).filter((i) => i >= 0);
  if (players.length < 2) return false;

  s.handNo += 1;
  s.phase = "preflop";
  s.board = [];
  s.winners = [];
  s.seed = shuffle.seed;
  s.seedHash = shuffle.root;
  s.deck = finalDeck(shuffle);
  s.lock = null;
  s.collectUntil = null;
  for (const seat of s.seats) {
    if (!seat) continue;
    seat.inHand = false;
    seat.folded = false;
    seat.allIn = false;
    seat.acted = false;
    seat.bet = 0;
    seat.contributed = 0;
    seat.hole = null;
    seat.shown = false;
    seat.lastAction = null;
  }
  for (const i of players) s.seats[i]!.inHand = true;

  const inHand = (seat: Seat) => seat.inHand;
  s.button = nextIdx(s, s.button, inHand);
  if (players.length === 2) {
    s.sbSeat = s.button;
    s.bbSeat = nextIdx(s, s.button, inHand);
  } else {
    s.sbSeat = nextIdx(s, s.button, inHand);
    s.bbSeat = nextIdx(s, s.sbSeat, inHand);
  }
  // deal two (Hold'em) or four (Omaha) cards each, starting left of the button
  const dealt: FairRecord["dealt"] = [];
  let i = s.button;
  for (let round = 0; round < holeCount(cfg); round++) {
    for (let k = 0; k < players.length; k++) {
      i = nextIdx(s, i, inHand);
      const seat = s.seats[i]!;
      if (round === 0) dealt.push({ userId: seat.userId, name: seat.username });
      seat.hole = seat.hole || [];
      seat.hole.push(s.deck.shift()!);
    }
  }
  s.fair = { hand: s.handNo, holes: holeCount(cfg), dealt, players: shuffle.players };
  post(s, s.sbSeat, cfg.sb);
  post(s, s.bbSeat, cfg.bb);
  s.seats[s.sbSeat]!.lastAction = "SB";
  s.seats[s.bbSeat]!.lastAction = "BB";
  s.currentBet = cfg.bb;
  s.minRaise = cfg.bb;
  log(s, `Hand #${s.handNo} started`);
  progress(s, cfg, now, s.bbSeat, fx);
  return true;
}

function post(s: TableState, i: number, amount: number) {
  const seat = s.seats[i]!;
  const a = Math.min(amount, seat.stack);
  seat.stack -= a;
  seat.bet += a;
  seat.contributed += a;
  if (seat.stack === 0) seat.allIn = true;
}

/** Decide who acts next, or advance streets / finish the hand. */
function progress(s: TableState, cfg: TableConfig, now: number, from: number, fx: Effects) {
  for (;;) {
    const live = s.seats.filter((x): x is Seat => !!x && x.inHand && !x.folded);
    if (live.length === 1) {
      finishUncontested(s, cfg, now, fx);
      return;
    }
    const canAct = s.seats.map((x, i) => ({ x, i })).filter(({ x }) => x && x.inHand && !x.folded && !x.allIn) as { x: Seat; i: number }[];
    const pending = canAct.filter(({ x }) => !x.acted || x.bet < s.currentBet);
    const streetOver = pending.length === 0 || (canAct.length === 1 && canAct[0].x.bet >= s.currentBet && live.length > 1);
    if (!streetOver) {
      const nxt = nextIdx(s, from, (x) => x.inHand && !x.folded && !x.allIn && (!x.acted || x.bet < s.currentBet));
      s.toAct = nxt;
      s.deadline = now + (s.seats[nxt]!.status === "sitout" ? 3_000 : cfg.actionMs);
      return;
    }
    // street over: reset bets
    for (const x of s.seats) if (x) x.bet = 0;
    s.currentBet = 0;
    s.minRaise = cfg.bb;
    if (s.phase === "river" || canAct.length <= 1) {
      while (s.board.length < 5) s.board.push(s.deck.shift()!);
      showdown(s, cfg, now, fx);
      return;
    }
    if (s.phase === "preflop") {
      s.board.push(s.deck.shift()!, s.deck.shift()!, s.deck.shift()!);
      s.phase = "flop";
    } else if (s.phase === "flop") {
      s.board.push(s.deck.shift()!);
      s.phase = "turn";
    } else {
      s.board.push(s.deck.shift()!);
      s.phase = "river";
    }
    for (const x of s.seats)
      if (x && x.inHand && !x.folded) {
        x.acted = false;
        if (!x.allIn) x.lastAction = null;
      }
    from = s.button;
  }
}

function returnUncalled(s: TableState) {
  const contribs = s.seats.map((x, i) => ({ x, i })).filter(({ x }) => x && x.contributed > 0) as { x: Seat; i: number }[];
  if (contribs.length === 0) return;
  contribs.sort((a, b) => b.x.contributed - a.x.contributed);
  const top = contribs[0];
  const second = contribs[1]?.x.contributed ?? 0;
  const excess = top.x.contributed - second;
  if (excess > 0 && top.x.inHand && !top.x.folded) {
    top.x.contributed -= excess;
    top.x.stack += excess;
    if (top.x.stack > 0) top.x.allIn = false;
  }
}

function completeHand(
  s: TableState,
  cfg: TableConfig,
  now: number,
  fx: Effects,
  won: Map<number, number>,
  hands: Map<number, { category: number; name: string }>,
  showdownHappened: boolean,
) {
  const pot = s.seats.reduce((a, x) => a + (x && x.inHand ? x.contributed : 0), 0);
  const winners: Winner[] = [];
  for (const [i, amt] of won) {
    const seat = s.seats[i]!;
    seat.stack += amt;
    winners.push({ seat: i, userId: seat.userId, username: seat.username, amount: amt, hand: hands.get(i)?.name ?? null });
    log(s, `${seat.username} wins ${fmt(cfg, amt)}${hands.get(i) ? ` with ${hands.get(i)!.name}` : ""}`);
  }
  s.winners = winners;
  fx.hands.push({
    handNo: s.handNo,
    seed: s.seed!,
    seedHash: s.seedHash!,
    fair: s.fair?.hand === s.handNo ? s.fair : null,
    board: [...s.board],
    pot,
    showdown: showdownHappened,
    players: s.seats
      .filter((x): x is Seat => !!x && x.inHand)
      .map((x) => {
        const i = s.seats.indexOf(x);
        return {
          userId: x.userId,
          contributed: x.contributed,
          won: won.get(i) ?? 0,
          category: hands.get(i)?.category ?? null,
          handName: hands.get(i)?.name ?? null,
          hole: x.hole ? [...x.hole] : null,
          shown: x.shown,
          folded: x.folded,
        };
      }),
  });
  s.lastHand = { handNo: s.handNo, seedHash: s.seedHash!, board: [...s.board], winners };
  s.phase = "complete";
  s.toAct = null;
  s.deck = [];
  s.deadline = now + (showdownHappened ? SHOWDOWN_MS : UNCONTESTED_MS);
  for (const x of s.seats)
    if (x) {
      x.bet = 0;
      x.allIn = false;
    }
}

function finishUncontested(s: TableState, cfg: TableConfig, now: number, fx: Effects) {
  returnUncalled(s);
  const winnerIdx = s.seats.findIndex((x) => x && x.inHand && !x.folded);
  const pot = s.seats.reduce((a, x) => a + (x && x.inHand ? x.contributed : 0), 0);
  completeHand(s, cfg, now, fx, new Map([[winnerIdx, pot]]), new Map(), false);
}

function showdown(s: TableState, cfg: TableConfig, now: number, fx: Effects) {
  returnUncalled(s);
  const live = s.seats.map((x, i) => ({ x, i })).filter(({ x }) => x && x.inHand && !x.folded) as { x: Seat; i: number }[];
  const all = s.seats.map((x, i) => ({ x, i })).filter(({ x }) => x && x.inHand) as { x: Seat; i: number }[];
  const values = new Map<number, ReturnType<typeof bestHand>>();
  for (const { x, i } of live) {
    values.set(i, bestHand(cfg.game, x.hole!, s.board));
    x.shown = true;
  }
  const levels = [...new Set(live.map(({ x }) => x.contributed))].sort((a, b) => a - b);
  const won = new Map<number, number>();
  let prev = 0;
  levels.forEach((level, li) => {
    const isTop = li === levels.length - 1;
    let amount = 0;
    for (const { x } of all) {
      const cap = isTop ? x.contributed : Math.min(x.contributed, level);
      amount += Math.max(0, cap - Math.min(x.contributed, prev));
    }
    prev = level;
    if (amount === 0) return;
    const eligible = live.filter(({ x }) => x.contributed >= level);
    const best = Math.max(...eligible.map(({ i }) => values.get(i)!.score));
    const winners = eligible.filter(({ i }) => values.get(i)!.score === best).map(({ i }) => i);
    // order winners clockwise from the button for odd chips
    const n = s.seats.length;
    const dist = (x: number) => (x - s.button - 1 + 2 * n) % n;
    winners.sort((a, b) => dist(a) - dist(b));
    const unit = cfg.unit ?? 1;
    const share = Math.floor(amount / winners.length / unit) * unit;
    let rem = amount - share * winners.length;
    for (const w of winners) {
      const odd = Math.min(rem, unit);
      won.set(w, (won.get(w) ?? 0) + share + odd);
      rem -= odd;
    }
  });
  const hands = new Map<number, { category: number; name: string }>();
  for (const [i, v] of values) hands.set(i, { category: v.category, name: v.name });
  completeHand(s, cfg, now, fx, won, hands, true);
}

export type Action = "fold" | "check" | "call" | "raise" | "allin";

export function legalActions(s: TableState, cfg: TableConfig, i: number) {
  const seat = s.seats[i];
  if (!seat || s.toAct !== i || !isBetting(s.phase)) return null;
  const toCall = Math.min(s.currentBet - seat.bet, seat.stack);
  const maxTo = maxRaiseTo(s, cfg, seat);
  const minTo = Math.min(s.currentBet === 0 ? cfg.bb : s.currentBet + s.minRaise, maxTo);
  const othersCanAct = s.seats.some((x, j) => j !== i && x && x.inHand && !x.folded && !x.allIn);
  return {
    canCheck: toCall === 0,
    toCall,
    canRaise: maxTo > s.currentBet && othersCanAct,
    minRaiseTo: minTo,
    maxRaiseTo: maxTo,
    pot: s.seats.reduce((a, x) => a + (x ? x.contributed : 0), 0),
    currentBet: s.currentBet,
  };
}

export function act(s: TableState, cfg: TableConfig, i: number, action: Action, amount: number, now: number, fx: Effects) {
  const seat = s.seats[i];
  if (!seat) throw new Error("No seat");
  if (!isBetting(s.phase) || s.toAct !== i) throw new Error("Not your turn");
  const toCall = s.currentBet - seat.bet;
  const pay = (a: number) => {
    seat.stack -= a;
    seat.bet += a;
    seat.contributed += a;
    if (seat.stack === 0) seat.allIn = true;
  };
  if (action === "allin") {
    const to = maxRaiseTo(s, cfg, seat);
    if (to <= s.currentBet) action = "call";
    else {
      action = "raise";
      amount = to;
    }
  }
  switch (action) {
    case "fold":
      seat.folded = true;
      seat.lastAction = "Fold";
      log(s, `${seat.username} folds`);
      break;
    case "check":
      if (toCall > 0) throw new Error("Cannot check");
      seat.lastAction = "Check";
      log(s, `${seat.username} checks`);
      break;
    case "call": {
      if (toCall <= 0) throw new Error("Nothing to call");
      const a = Math.min(toCall, seat.stack);
      pay(a);
      seat.lastAction = seat.allIn ? "All-in" : "Call";
      log(s, `${seat.username} calls ${fmt(cfg, a)}`);
      break;
    }
    case "raise": {
      // NaN passes every comparison below, so refuse it here
      if (!Number.isSafeInteger(amount)) throw new Error("Invalid amount");
      const maxTo = maxRaiseTo(s, cfg, seat);
      const unit = cfg.unit ?? 1;
      const to = amount === maxTo ? maxTo : Math.floor(amount / unit) * unit;
      if (to > seat.bet + seat.stack) throw new Error("Not enough chips");
      if (to > maxTo) throw new Error(`Pot limit: the most you can raise to is ${fmt(cfg, maxTo)}`);
      if (to <= s.currentBet) throw new Error("Raise must exceed current bet");
      const minTo = s.currentBet === 0 ? cfg.bb : s.currentBet + s.minRaise;
      if (to < minTo && to !== maxTo) throw new Error(`Minimum raise is to ${fmt(cfg, minTo)}`);
      const raiseSize = to - s.currentBet;
      const wasBet = s.currentBet === 0;
      pay(to - seat.bet);
      if (raiseSize >= s.minRaise) s.minRaise = raiseSize;
      s.currentBet = to;
      for (const x of s.seats) if (x && x !== seat && x.inHand && !x.folded && !x.allIn) x.acted = false;
      seat.lastAction = seat.allIn ? "All-in" : wasBet ? "Bet" : "Raise";
      log(s, `${seat.username} ${seat.allIn ? "goes all-in to" : wasBet ? "bets" : "raises to"} ${fmt(cfg, to)}`);
      break;
    }
    default:
      throw new Error("Unknown action");
  }
  seat.acted = true;
  if (action !== "fold") seat.timeouts = 0;
  progress(s, cfg, now, i, fx);
}

/** Player wants to leave. Folds them if needed; chips paid out now or at hand end. */
export function leave(s: TableState, cfg: TableConfig, i: number, now: number, fx: Effects) {
  const seat = s.seats[i];
  if (!seat) return;
  if (seat.status === "reserved") {
    s.seats[i] = null;
    return;
  }
  seat.leaving = true;
  if (seat.inHand && isBetting(s.phase) && !seat.folded) {
    if (seat.allIn) return; // can't fold an all-in; paid out after the hand
    if (s.toAct === i) {
      act(s, cfg, i, "fold", 0, now, fx);
    } else {
      seat.folded = true;
      seat.lastAction = "Fold";
      log(s, `${seat.username} folds`);
      const live = s.seats.filter((x) => x && x.inHand && !x.folded);
      if (live.length === 1) progress(s, cfg, now, i, fx);
    }
  }
  if (!seat.inHand || s.phase === "complete" || s.phase === "waiting") {
    removeSeat(s, i, fx, "leave");
  } else if (seat.folded && seat.stack > 0) {
    // Hand still running: their chips already in the pot stay there, but the rest of
    // their stack goes home right now. The empty seat is cleared after the hand.
    fx.payouts.push({ userId: seat.userId, wallet: seat.wallet, amount: seat.stack, reason: "leave" });
    seat.stack = 0;
  }
}

/** Seal the next hand's deck and fix the list of players' sealed numbers that will be mixed into it. */
function lockShuffle(s: TableState, now: number, newSeed: () => string) {
  const seed = newSeed();
  s.lock = { hand: s.handNo + 1, seed, root: rootOf(seed), until: now + OPEN_MS, players: [] };
  for (const x of s.seats) {
    if (!x || !x.nextHash || x.leaving || x.status !== "active") continue;
    s.lock.players.push({ userId: x.userId, name: x.username, hash: x.nextHash, seed: null });
    x.nextHash = null; // each number is used once
  }
}

/** Is the next shuffle ready to deal? If not, sets the moment to stop waiting for players. */
function shuffleReady(s: TableState, cfg: TableConfig, now: number, newSeed: () => string): ShuffleLock | null {
  const ready = s.seats.filter((x): x is Seat => !!x && eligibleForHand(x, cfg));
  if (ready.length < 2) {
    s.lock = null;
    s.collectUntil = null;
    return null;
  }
  if (s.lock?.hand !== s.handNo + 1) {
    if (ready.some((x) => !isBotId(x.userId) && !x.nextHash)) {
      s.collectUntil ??= now + COLLECT_MS;
      if (now < s.collectUntil) {
        s.deadline = s.collectUntil;
        return null;
      }
    }
    lockShuffle(s, now, newSeed);
  }
  const lock = s.lock!;
  if (now < lock.until && lock.players.some((p) => !p.seed && ready.some((x) => x.userId === p.userId))) {
    s.deadline = lock.until;
    return null;
  }
  return lock;
}

/** Advance time: timeouts, disconnects, between-hand cleanup, new hands. */
export function tick(s: TableState, cfg: TableConfig, now: number, fx: Effects, newSeed: () => string) {
  for (let guard = 0; guard < 20; guard++) {
    // expire stale reservations
    s.seats.forEach((x, i) => {
      if (x && x.status === "reserved" && x.reservedUntil !== null && x.reservedUntil < now) s.seats[i] = null;
    });
    // disconnects -> sit out
    for (const x of s.seats) {
      if (x && x.status === "active" && now - x.lastSeen > DISCONNECT_MS) {
        x.status = "sitout";
        x.sitoutSince = now;
        x.sitoutReason = "disconnect";
      }
    }
    // action timeout
    if (isBetting(s.phase) && s.toAct !== null && s.deadline !== null && now >= s.deadline) {
      const i = s.toAct;
      const seat = s.seats[i]!;
      const canCheck = s.currentBet - seat.bet <= 0;
      seat.timeouts += 1;
      if (seat.timeouts >= 2 && seat.status === "active") {
        seat.status = "sitout";
        seat.sitoutSince = now;
        seat.sitoutReason = "timeout";
      }
      act(s, cfg, i, canCheck ? "check" : "fold", 0, now, fx);
      continue;
    }
    // lock the next shuffle as soon as a hand ends, so players can open their numbers during the pause
    if (s.phase === "complete" && s.lock?.hand !== s.handNo + 1) lockShuffle(s, now, newSeed);
    if (s.phase === "complete" && s.deadline !== null && now >= s.deadline) {
      s.phase = "waiting";
      s.board = [];
      s.toAct = null;
      s.deadline = null;
      s.winners = [];
      for (const x of s.seats)
        if (x) {
          x.inHand = false;
          x.folded = false;
          x.hole = null;
          x.shown = false;
          x.contributed = 0;
          x.bet = 0;
          x.lastAction = null;
        }
    }
    if (s.phase === "waiting") {
      s.seats.forEach((x, i) => {
        if (!x || x.status === "reserved") return;
        if (x.leaving) removeSeat(s, i, fx, "leave");
        else if (x.stack === 0) removeSeat(s, i, fx, "bust");
        else if (x.status === "sitout" && x.sitoutSince !== null && now - x.sitoutSince > SITOUT_KICK_MS) removeSeat(s, i, fx, "idle");
        else if (x.status === "active" && x.stack < cfg.bb) {
          x.status = "sitout";
          x.sitoutSince = now;
          x.sitoutReason = "broke";
        }
      });
      s.deadline = null;
      const shuffle = shuffleReady(s, cfg, now, newSeed);
      if (shuffle && startHand(s, cfg, now, shuffle, fx)) continue;
    }
    return;
  }
}

/** Next moment at which this table needs a tick even if nobody is watching. */
export function nextDeadline(s: TableState): number | null {
  const ds: number[] = [];
  if (s.deadline) ds.push(s.deadline);
  if (s.botAt) ds.push(s.botAt);
  for (const x of s.seats) {
    if (!x) continue;
    if (x.status === "reserved" && x.reservedUntil) ds.push(x.reservedUntil);
    if (x.status === "active") ds.push(x.lastSeen + DISCONNECT_MS);
    if (x.status === "sitout" && x.sitoutSince) ds.push(x.sitoutSince + SITOUT_KICK_MS);
  }
  return ds.length ? Math.min(...ds) : null;
}

/** The next shuffle as a player's browser may see it. Never includes the server's seed or anyone's opened number. */
export function shuffleFor(s: TableState, userId: string | null) {
  const me = userId ? s.seats.find((x) => x && x.userId === userId) : null;
  return {
    shuffle: s.lock
      ? {
          hand: s.lock.hand,
          root: s.lock.root,
          players: s.lock.players.map((p) => ({ name: p.name, hash: p.hash, mine: p.userId === userId, opened: !!p.seed })),
        }
      : null,
    /** the server has no sealed number from you for the shuffle after that */
    needHash: !!me && !me.nextHash,
  };
}

/** Client-safe projection: hides the deck, seed and other players' hole cards. */
export function viewFor(s: TableState, cfg: TableConfig, userId: string | null) {
  const mySeat = userId ? s.seats.findIndex((x) => x && x.userId === userId) : -1;
  return {
    handNo: s.handNo,
    phase: s.phase,
    button: s.button,
    sbSeat: s.sbSeat,
    bbSeat: s.bbSeat,
    board: s.board,
    toAct: s.toAct,
    currentBet: s.currentBet,
    deadline: s.deadline,
    seedHash: s.seedHash,
    winners: s.winners,
    // older saved states still hold the seed here; it would give away folded cards
    lastHand: s.lastHand && { handNo: s.lastHand.handNo, seedHash: s.lastHand.seedHash, board: s.lastHand.board, winners: s.lastHand.winners },
    ...shuffleFor(s, userId),
    log: s.log.slice(-12),
    pot: isBetting(s.phase) ? s.seats.reduce((a, x) => a + (x ? x.contributed : 0), 0) : 0,
    mySeat,
    legal: mySeat >= 0 ? legalActions(s, cfg, mySeat) : null,
    seats: s.seats.map((x, i) =>
      x
        ? {
            userId: x.userId,
            username: x.username,
            avatar: x.avatar,
            level: x.level,
            status: x.status,
            leaving: x.leaving,
            stack: x.stack,
            inHand: x.inHand,
            folded: x.folded,
            allIn: x.allIn,
            bet: x.bet,
            lastAction: x.lastAction,
            sitoutReason: x.sitoutReason,
            hole: x.hole ? (i === mySeat || x.shown ? x.hole : x.hole.map(() => "??")) : null,
          }
        : null,
    ),
  };
}

export type TableView = ReturnType<typeof viewFor>;
