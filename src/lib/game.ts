import "server-only";
import { randomBytes, randomInt } from "crypto";
import type postgres from "postgres";
import { ACTION_MS, CHIP, MAX_ROOMS, TABLES, isFree, makeDef, type Currency, type Game, type TableDef } from "./config";
import { db, type UserRow } from "./db";
import { bad, defer } from "./api";
import {
  act,
  emptyState,
  leave,
  legalActions,
  newEffects,
  newSeat,
  nextDeadline,
  tick,
  viewFor,
  type Action,
  type Effects,
  type TableConfig,
  type TableState,
} from "./poker/engine";
import { BADGES, levelFromXp, XP } from "./progression";
import { BOT_INFO, BOT_PREFIX, botLevelOf, botName, isBotId, type BotLevel } from "./poker/botIds";
import { decide, thinkMs, type BotView } from "./poker/bots";
import { openNumber, proofOf, type FairRecord } from "./poker/fair";
import { processPayouts } from "./payments";

type Tx = postgres.TransactionSql;

/** A table's settings: lobby tables from config, private rooms from their row. */
export async function getDef(id: string): Promise<TableDef> {
  const t = TABLES.find((x) => x.id === id);
  if (t) return t;
  const sql = await db();
  const [row] = await sql<{ def: TableDef | null }[]>`select def from poker_tables where id = ${id} and private`;
  if (!row?.def) throw bad("Table not found", 404);
  return row.def;
}

const defOf = (id: string, rowDef: TableDef | null) => {
  const d = TABLES.find((x) => x.id === id) ?? rowDef;
  if (!d) throw bad("Table not found", 404);
  return d;
};

export function cfgOf(t: TableDef): TableConfig {
  return {
    sb: t.sb,
    bb: t.bb,
    maxSeats: t.maxSeats,
    minBuyin: t.minBuyin,
    maxBuyin: t.maxBuyin,
    actionMs: ACTION_MS,
    chips: isFree(t),
    unit: isFree(t) ? CHIP : 1,
    game: t.game ?? "nlh",
  };
}

const seed = () => randomBytes(32).toString("hex");

/**
 * Run `fn` against a table's state under a row lock. Time is advanced first
 * (timeouts, new hands). Side effects (stats, payouts) are written in the same
 * transaction; payouts are broadcast on-chain after the response is sent.
 */
export async function withTable<T>(tableId: string, fn: (s: TableState, cfg: TableConfig, fx: Effects, now: number, tx: Tx) => T | Promise<T>): Promise<T> {
  const sql = await db();
  const payoutIds: string[] = [];
  const result = await sql.begin(async (tx) => {
    const [row] = await tx<{ state: TableState; def: TableDef | null }[]>`select state, def from poker_tables where id = ${tableId} for update`;
    if (!row) throw bad("Table not found", 404);
    const def = defOf(tableId, row.def);
    const cfg = cfgOf(def);
    const s = row.state;
    const now = Date.now();
    const fx = newEffects();
    tick(s, cfg, now, fx, seed);
    const out = await fn(s, cfg, fx, now, tx);
    tick(s, cfg, now, fx, seed);
    if (cfg.chips) runBots(s, cfg, now, fx);
    await applyEffects(tx, def, s, fx, payoutIds);
    const nt = nextDeadline(s);
    await tx`update poker_tables set state = ${tx.json(s as never)}, next_tick = ${nt ? new Date(nt) : null}, updated_at = now() where id = ${tableId}`;
    return out;
  });
  if (payoutIds.length) defer(() => processPayouts(payoutIds));
  return result as T;
}

async function applyEffects(tx: Tx, def: TableDef, s: TableState, fx: Effects, payoutIds: string[]) {
  if (isFree(def)) return applyFreeEffects(tx, def, s, fx);
  for (const p of fx.payouts) {
    if (p.amount <= 0) continue;
    const [r] = await tx<{ id: string }[]>`
      insert into payouts (user_id, wallet, amount, table_id, reason)
      values (${p.userId}, ${p.wallet}, ${p.amount}, ${def.id}, ${p.reason}) returning id`;
    payoutIds.push(r.id);
  }
  for (const h of fx.hands) {
    await tx`insert into hands (table_id, hand_no, seed, seed_hash, board, pot, players, fair)
             values (${def.id}, ${h.handNo}, ${h.seed}, ${h.seedHash}, ${h.board}, ${h.pot}, ${tx.json(h.players as never)}, ${h.fair ? tx.json(h.fair as never) : null})`;
    for (const p of h.players) {
      const net = p.won - p.contributed;
      const wonHand = p.won > 0;
      const xp = XP.handPlayed + (wonHand ? XP.handWon + Math.min(XP.maxPotBonus, Math.floor((p.won / 1e6) * XP.perDollarWon)) : 0);
      const [u] = await tx<Pick<UserRow, "xp" | "hands_played" | "hands_won" | "badges">[]>`
        update users set
          hands_played = hands_played + 1,
          hands_won = hands_won + ${wonHand ? 1 : 0},
          net_profit = net_profit + ${net},
          total_won = coalesce(total_won, 0) + ${p.won},
          total_wagered = total_wagered + ${p.contributed},
          biggest_pot = greatest(biggest_pot, ${p.won}),
          xp = xp + ${xp}
        where id = ${p.userId}
        returning xp, hands_played, hands_won, badges`;
      if (!u) continue;
      const earned: string[] = [];
      const has = (b: string) => u.badges.includes(b) || earned.includes(b);
      const give = (b: string, cond: boolean) => cond && !has(b) && BADGES[b] && earned.push(b);
      give("first_blood", wonHand);
      give("whale", p.won >= 100e6);
      give("quads", wonHand && p.category === 7);
      give("straight_flush", wonHand && p.category === 8);
      give("royal", wonHand && p.category === 9);
      give("grinder", u.hands_played >= 1000);
      give("centurion", u.hands_won >= 100);
      if (earned.length) await tx`update users set badges = badges || ${earned}::text[] where id = ${p.userId}`;
      const seat = s.seats.find((x) => x && x.userId === p.userId);
      if (seat) seat.level = levelFromXp(u.xp);
    }
  }
}

/**
 * Free-chip tables: chips go back to the player's chip balance instead of their wallet, and hands
 * don't touch money stats, leaderboards or money badges. They still earn XP for playing and winning
 * against other people (no pot-size bonus) and are kept in hand history.
 */
async function applyFreeEffects(tx: Tx, def: TableDef, s: TableState, fx: Effects) {
  for (const p of fx.payouts) {
    if (p.amount > 0 && !isBotId(p.userId)) await tx`update users set play_chips = play_chips + ${p.amount} where id = ${p.userId}`;
  }
  for (const h of fx.hands) {
    // bots have no account: keep their name in the record so the hand history can show it
    const players = h.players.map((p) => (isBotId(p.userId) ? { ...p, username: s.seats.find((x) => x?.userId === p.userId)?.username ?? "Bot" } : p));
    await tx`insert into hands (table_id, hand_no, seed, seed_hash, board, pot, players, fair)
             values (${def.id}, ${h.handNo}, ${h.seed}, ${h.seedHash}, ${h.board}, ${h.pot}, ${tx.json(players as never)}, ${h.fair ? tx.json(h.fair as never) : null})`;
    // XP only for hands against other people, so levels can't be farmed off bots
    const humans = h.players.filter((p) => !isBotId(p.userId));
    if (humans.length < 2) continue;
    for (const p of humans) {
      const xp = XP.handPlayed + (p.won > 0 ? XP.handWon : 0);
      const [u] = await tx<{ xp: number }[]>`update users set xp = xp + ${xp} where id = ${p.userId} returning xp`;
      const seat = s.seats.find((x) => x && x.userId === p.userId);
      if (u && seat) seat.level = levelFromXp(u.xp);
    }
  }
}

/** Sit down at a free-chip table: chips leave the chip balance and you're seated in one step. */
export async function freeBuyIn(u: UserRow & { username: string; wallet: string }, tableId: string, seatIdx: number, amount: number) {
  const def = await getDef(tableId);
  if (!isFree(def)) throw bad("This table plays for USDC");
  if (amount % CHIP !== 0) throw bad("Buy in with whole chips");
  return withTable(tableId, async (s, cfg, _fx, now, tx) => {
    reserveSeatIn(s, cfg, u, seatIdx, amount, now);
    const [r] = await tx<{ play_chips: number }[]>`
      update users set play_chips = play_chips - ${amount} where id = ${u.id} and play_chips >= ${amount} returning play_chips`;
    if (!r) throw bad("Not enough free chips. Claim your daily 1,000 to top up.");
    const seat = s.seats[seatIdx]!;
    seat.status = "active";
    seat.reservedUntil = null;
    seat.stack = amount;
    seat.lastSeen = now;
    return { seated: true, free: true, chips: r.play_chips };
  });
}

/** Read a table, ticking/marking presence only when needed (keeps polling cheap). */
export async function readTable(tableId: string, userId: string | null) {
  const sql = await db();
  const [row] = await sql<
    { state: TableState; next_tick: Date | null; def: TableDef | null }[]
  >`select state, next_tick, def from poker_tables where id = ${tableId}`;
  if (!row) throw bad("Table not found", 404);
  const def = defOf(tableId, row.def);
  const cfg = cfgOf(def);
  const now = Date.now();
  const seat = userId ? row.state.seats.find((x) => x && x.userId === userId) : null;
  const needsTick = row.next_tick && row.next_tick.getTime() <= now;
  const needsSeen = seat && now - seat.lastSeen > 8_000;
  let state = row.state;
  if (needsTick || needsSeen) {
    state = await withTable(tableId, (s, _c, _fx, n) => {
      const me = userId ? s.seats.find((x) => x && x.userId === userId) : null;
      if (me) {
        me.lastSeen = n;
        if (me.status === "sitout" && me.sitoutReason === "disconnect") {
          me.status = "active";
          me.sitoutReason = null;
          me.sitoutSince = null;
        }
      }
      return s;
    });
  }
  return { table: def, view: viewFor(state, cfg, userId), serverTime: now };
}

export async function tickDueTables() {
  const sql = await db();
  const due = await sql<{ id: string }[]>`select id from poker_tables where next_tick is not null and next_tick <= now()`;
  for (const { id } of due) {
    await withTable(id, () => null).catch((e) => console.error("tick", id, e));
  }
}

export async function playerAction(userId: string, tableId: string, action: Action, amount: number) {
  return withTable(tableId, (s, cfg, fx, now) => {
    const i = s.seats.findIndex((x) => x && x.userId === userId);
    if (i < 0) throw bad("You are not seated here");
    s.seats[i]!.lastSeen = now;
    try {
      act(s, cfg, i, action, amount, now, fx);
    } catch (e) {
      throw bad((e as Error).message);
    }
    return viewFor(s, cfg, userId);
  });
}

/**
 * A player's part in the shuffle: open the number they sealed for the locked shuffle, and/or hand in
 * the sealed number for the one after. A sealed number can't be replaced once it's in.
 */
export async function mixShuffle(userId: string, tableId: string, m: { hand?: number; seed?: string; nextHash?: string }) {
  return withTable(tableId, (s, cfg) => {
    const me = s.seats.find((x) => x && x.userId === userId);
    if (!me) throw bad("You are not seated here");
    if (m.seed && s.lock && s.lock.hand === m.hand) openNumber(s.lock, userId, m.seed);
    if (m.nextHash && !me.nextHash) me.nextHash = m.nextHash;
    return { s, cfg };
  }).then(({ s, cfg }) => viewFor(s, cfg, userId));
}

/** Everything needed to check a finished hand. Unseals the board, cards shown at showdown and the viewer's own. */
export async function handProof(tableId: string, handNo: number, userId: string | null) {
  const sql = await db();
  const [h] = await sql<{ seed: string; board: string[]; fair: FairRecord | null; players: { userId: string; hole: string[] | null; shown: boolean }[] }[]>`
    select seed, board, fair, players from hands where table_id = ${tableId} and hand_no = ${handNo} order by id desc limit 1`;
  if (!h) throw bad("Hand not found", 404);
  if (!h.fair) throw bad("This hand was played before the new shuffle and can no longer be checked", 410);
  const show = h.players.filter((p) => p.hole && (p.shown || p.userId === userId)) as { userId: string; hole: string[] }[];
  return proofOf(h.seed, h.fair, h.board, show);
}

export async function leaveTable(userId: string, tableId: string) {
  return withTable(tableId, (s, cfg, fx, now) => {
    const i = s.seats.findIndex((x) => x && x.userId === userId);
    if (i < 0) throw bad("You are not seated here");
    leave(s, cfg, i, now, fx);
    const paid = fx.payouts.filter((p) => p.userId === userId).reduce((a, p) => a + p.amount, 0);
    return { cashedOut: paid, view: viewFor(s, cfg, userId) };
  });
}

export async function setSitout(userId: string, tableId: string, sitout: boolean) {
  return withTable(tableId, (s, cfg, _fx, now) => {
    const seat = s.seats.find((x) => x && x.userId === userId);
    if (!seat || seat.status === "reserved") throw bad("You are not seated here");
    seat.lastSeen = now;
    if (sitout) {
      seat.status = "sitout";
      seat.sitoutReason = "manual";
      seat.sitoutSince = now;
    } else {
      if (seat.stack < cfg.bb) throw bad("Not enough chips to play. Leave the table to cash out.");
      seat.status = "active";
      seat.sitoutReason = null;
      seat.sitoutSince = null;
      seat.timeouts = 0;
    }
    return viewFor(s, cfg, userId);
  });
}

export function reserveSeatIn(
  s: TableState,
  cfg: TableConfig,
  u: UserRow & { username: string; wallet: string },
  seatIdx: number,
  amount: number,
  now: number,
) {
  if (!Number.isInteger(seatIdx) || seatIdx < 0 || seatIdx >= s.seats.length) throw bad("Invalid seat");
  if (s.seats.some((x) => x && x.userId === u.id)) throw bad("You are already seated at this table");
  if (s.seats[seatIdx]) throw bad("That seat is taken");
  if (!Number.isInteger(amount) || amount < cfg.minBuyin || amount > cfg.maxBuyin) throw bad("Buy-in out of range");
  s.seats[seatIdx] = newSeat({
    userId: u.id,
    username: u.username,
    avatar: u.avatar,
    level: levelFromXp(u.xp),
    wallet: u.wallet,
    now,
    reservedUntil: now + 120_000,
  });
}

/** Lobby summary for every table. */
export async function lobby() {
  const sql = await db();
  const rows = await sql<{ id: string; state: TableState }[]>`select id, state from poker_tables where not private`;
  return TABLES.map((t) => {
    const s = rows.find((r) => r.id === t.id)?.state;
    const seated = s ? s.seats.filter((x) => x && x.status !== "reserved") : [];
    return {
      ...t,
      players: seated.filter((x) => !isBotId(x!.userId)).length, // people, not bots
      seats: s ? s.seats.map((x) => (x && x.status !== "reserved" ? { username: x.username, avatar: x.avatar, level: x.level } : null)) : [],
      inPlay: seated.reduce((a, x) => a + (x ? x.stack + (["preflop", "flop", "turn", "river"].includes(s!.phase) ? x.contributed : 0) : 0), 0),
      phase: s?.phase ?? "waiting",
      handNo: s?.handNo ?? 0,
    };
  });
}

/* ============================ PRIVATE ROOMS ============================ */

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const privateId = (code: string) => `p-${code.toLowerCase()}`;
const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
const isEmpty = (s: TableState) => s.seats.every((x) => !x || isBotId(x.userId));

/** Create a private room. Anyone with the link or code can sit; it never shows in the lobby. */
export async function createPrivate(u: UserRow & { username: string }, opts: { game: Game; currency: Currency; stake: string; seats: number }) {
  if (opts.game !== "nlh" && opts.game !== "plo") throw bad("Pick a game");
  if (opts.currency !== "usdc" && opts.currency !== "chips") throw bad("Pick USDC or free chips");
  if (opts.seats !== 2 && opts.seats !== 6) throw bad("Tables are heads-up or 6-max");
  const sql = await db();
  return sql.begin(async (tx) => {
    // one at a time per player, so quick double clicks can't get past the limit
    await tx`select 1 from users where id = ${u.id} for update`;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from poker_tables where private and owner_id = ${u.id} and code is not null`;
    if (n >= MAX_ROOMS) throw bad(`You already have ${MAX_ROOMS} private tables. Delete one to make another.`);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      const id = privateId(code);
      const base = makeDef({ id, game: opts.game, currency: opts.currency, stake: opts.stake, seats: opts.seats });
      if (!base) throw bad("Unknown stakes");
      const def: TableDef = { ...base, name: `${u.username}'s ${base.name}`, private: true, code, host: u.username };
      const [row] = await tx<{ id: string }[]>`
        insert into poker_tables (id, state, def, private, code, owner_id)
        values (${id}, ${tx.json(emptyState(def.maxSeats) as never)}, ${tx.json(def as never)}, true, ${code}, ${u.id})
        on conflict do nothing returning id`;
      if (row) return def;
    }
    throw bad("Could not create the table, try again");
  });
}

/**
 * Delete a private table you created. Refused while anyone is seated or buying in, so nobody's money
 * is touched. The row stays for hand history and payouts; it just stops being joinable or listed.
 */
export async function deletePrivate(userId: string, id: string) {
  const sql = await db();
  const [own] = await sql`select 1 from poker_tables where id = ${id} and private and owner_id = ${userId} and code is not null`;
  if (!own) throw bad("Table not found", 404);
  await withTable(id, async (s, _cfg, _fx, _now, tx) => {
    if (s.seats.some((x) => x?.userId === userId)) throw bad("You're still seated there. Leave the table first.");
    if (!isEmpty(s)) throw bad("Players are still seated there. You can delete it once they leave.");
    await tx`update poker_tables set code = null where id = ${id}`;
  });
}

/** A private table that was deleted or timed out, with nobody left at it. */
export async function isClosed(id: string) {
  const sql = await db();
  const [row] = await sql<{ state: TableState }[]>`select state from poker_tables where id = ${id} and private and code is null`;
  return !!row && isEmpty(row.state);
}

/** Look up a private room by its code. */
export async function findPrivate(code: string) {
  const c = String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (c.length !== 6) throw bad("Codes are 6 characters");
  const sql = await db();
  const [row] = await sql<{ def: TableDef }[]>`select def from poker_tables where private and code = ${c}`;
  if (!row) throw bad("No table with that code", 404);
  return row.def;
}

/** Private rooms you created, with who's sitting. */
export async function myPrivateRooms(userId: string) {
  const sql = await db();
  const rows = await sql<{ def: TableDef; state: TableState }[]>`
    select def, state from poker_tables where private and owner_id = ${userId} and code is not null order by created_at desc`;
  return rows.map(({ def, state }) => ({ ...def, players: state.seats.filter((x) => x && x.status !== "reserved" && !isBotId(x.userId)).length }));
}

/**
 * Close private rooms that have sat empty for a day. The row is kept (hand history points at it);
 * only its code is freed, so nobody new can sit.
 */
export async function cleanupPrivate() {
  const sql = await db();
  const rows = await sql<{ id: string; state: TableState }[]>`
    select id, state from poker_tables where private and code is not null and updated_at < now() - interval '24 hours'`;
  for (const r of rows) if (isEmpty(r.state)) await sql`update poker_tables set code = null where id = ${r.id} and private`;
}

/** Closed private rooms can't take new players. */
export async function assertOpen(id: string) {
  if (TABLES.some((t) => t.id === id)) return;
  const sql = await db();
  const [row] = await sql<{ code: string | null }[]>`select code from poker_tables where id = ${id} and private`;
  if (!row) throw bad("Table not found", 404);
  if (!row.code) throw bad("This table has closed");
}

/** Every table id (lobby and private) that plays for this currency. */
export async function tableIds(currency: Currency) {
  const sql = await db();
  const rows = await sql<{ id: string }[]>`select id from poker_tables where private and def->>'currency' = ${currency}`;
  return [...TABLES.filter((t) => t.currency === currency).map((t) => t.id), ...rows.map((r) => r.id)];
}

/** Names for a set of table ids, private rooms included. */
export async function tableNames(ids: string[]) {
  const out = new Map<string, string>();
  const rest = ids.filter((id) => {
    const t = TABLES.find((x) => x.id === id);
    if (t) out.set(id, t.name);
    return !t;
  });
  if (rest.length) {
    const sql = await db();
    const rows = await sql<{ id: string; name: string }[]>`select id, def->>'name' as name from poker_tables where id = any(${rest})`;
    for (const r of rows) out.set(r.id, r.name);
  }
  return out;
}

/* ------------------------------- computer players ------------------------------- */

const MAX_BOTS_PER_CALL = 12;

const botBuyin = (cfg: TableConfig) => Math.min(cfg.maxBuyin, 100 * cfg.bb);

/** What the bot in seat i may see: its own cards and the public table, nothing else. */
function botView(s: TableState, cfg: TableConfig, i: number): BotView | null {
  const me = s.seats[i];
  const legal = legalActions(s, cfg, i);
  if (!me?.hole || !legal) return null;
  // chips bet beyond what this bot can match aren't its to win
  const cover = me.contributed + legal.toCall;
  return {
    game: cfg.game ?? "nlh",
    street: s.phase as BotView["street"],
    hole: me.hole,
    board: s.board,
    bb: cfg.bb,
    unit: cfg.unit ?? 1,
    pot: s.seats.reduce((a, x) => a + (x ? Math.min(x.contributed, cover) : 0), 0),
    toCall: legal.toCall,
    canCheck: legal.canCheck,
    canRaise: legal.canRaise,
    minRaiseTo: legal.minRaiseTo,
    maxRaiseTo: legal.maxRaiseTo,
    currentBet: s.currentBet,
    myBet: me.bet,
    stack: me.stack,
    opps: s.seats
      .filter((x, j): x is NonNullable<typeof x> => !!x && j !== i && x.inHand && !x.folded)
      .map((x) => ({ stack: x.stack, bet: x.bet, allIn: x.allIn, aggressor: x.bet > 0 && ["Bet", "Raise", "All-in"].includes(x.lastAction ?? "") })),
  };
}

/**
 * Let the computer players move. Each waits a short "thinking" time (s.botAt, which nextDeadline
 * reports so the table is ticked then). Bots keep themselves topped up, sit out while no person at
 * the table is playing, and leave five minutes after the last person goes.
 */
function runBots(s: TableState, cfg: TableConfig, now: number, fx: Effects) {
  const bots = () => s.seats.map((x, i) => (x && isBotId(x.userId) ? i : -1)).filter((i) => i >= 0);
  if (!bots().length) {
    s.botAt = null;
    return;
  }
  const people = s.seats.filter((x) => x && !isBotId(x.userId));
  const playing = people.some((x) => x!.status === "active");
  const topUp = () => {
    for (const i of bots()) {
      const b = s.seats[i]!;
      b.lastSeen = now;
      b.timeouts = 0;
      if (b.leaving) continue;
      // once a hand is complete its pot is paid, so a busted bot rebuys before the table clears it
      const idle = !b.inHand || s.phase === "complete";
      if (idle && b.stack < cfg.bb * 20) b.stack = botBuyin(cfg);
      if (playing && b.status === "sitout") {
        b.status = "active";
        b.sitoutReason = null;
        b.sitoutSince = null;
      } else if (!playing && b.status === "active" && idle) {
        // nobody to play against: sit out (refreshed so they aren't kicked while someone's seated)
        b.status = "sitout";
        b.sitoutReason = "manual";
      }
      // the usual five-minute limit only runs once everyone has gone, which leaves time to rebuy
      if (b.status === "sitout" && (people.length || !b.sitoutSince)) b.sitoutSince = now;
    }
  };
  topUp();
  for (let n = 0; n < MAX_BOTS_PER_CALL; n++) {
    const i = s.toAct;
    const b = i === null ? null : s.seats[i];
    const level = b ? botLevelOf(b.userId) : null;
    if (i === null || !b || !level) {
      s.botAt = null;
      break;
    }
    if (!s.botAt) s.botAt = now + thinkMs(level);
    if (now < s.botAt) break;
    s.botAt = null;
    const v = botView(s, cfg, i);
    if (!v) break;
    const m = decide(level, v);
    try {
      act(s, cfg, i, m.action, m.amount, now, fx);
    } catch {
      act(s, cfg, i, b.bet >= s.currentBet ? "check" : "fold", 0, now, fx);
    }
    tick(s, cfg, now, fx, seed);
    topUp();
  }
}

/** Seat a computer player at a free-chip table. Only someone sitting at the table can call one. */
export async function addBot(userId: string, tableId: string, seatIdx: number, level: BotLevel) {
  const def = await getDef(tableId);
  if (!isFree(def)) throw bad("Bots only play at free-chip tables");
  return withTable(tableId, (s, cfg, _fx, now) => {
    if (!s.seats.some((x) => x && x.userId === userId)) throw bad("Sit down first, then call a bot");
    if (!Number.isInteger(seatIdx) || seatIdx < 0 || seatIdx >= s.seats.length) throw bad("No such seat");
    if (s.seats[seatIdx]) throw bad("That seat is taken");
    const taken = new Set(s.seats.map((x) => x?.username));
    const username = s.seats.map((_, n) => botName(level, n + 1)).find((n) => !taken.has(n))!;
    const seat = newSeat({
      userId: `${BOT_PREFIX}${level}:${randomBytes(4).toString("hex")}`,
      username,
      avatar: BOT_INFO[level].avatar,
      level: 0,
      wallet: "",
      now,
      reservedUntil: 0,
    });
    seat.status = "active";
    seat.reservedUntil = null;
    seat.stack = botBuyin(cfg);
    s.seats[seatIdx] = seat;
    return viewFor(s, cfg, userId);
  });
}

/** Send a computer player away (it folds if it's in a hand). Anyone seated at the table may. */
export async function removeBot(userId: string, tableId: string, seatIdx: number) {
  return withTable(tableId, (s, cfg, fx, now) => {
    if (!s.seats.some((x) => x && x.userId === userId)) throw bad("You are not seated here");
    const b = s.seats[seatIdx];
    if (!b || !isBotId(b.userId)) throw bad("That seat isn't a bot");
    leave(s, cfg, seatIdx, now, fx);
    return viewFor(s, cfg, userId);
  });
}
