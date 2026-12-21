import "server-only";
import { randomBytes } from "crypto";
import type postgres from "postgres";
import { ACTION_MS, CHIP, TABLES, isFree, type TableDef } from "./config";
import { db, type UserRow } from "./db";
import { bad, defer } from "./api";
import {
  act,
  leave,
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
import { processPayouts } from "./payments";

type Tx = postgres.TransactionSql;

export function tableDef(id: string): TableDef {
  const t = TABLES.find((x) => x.id === id);
  if (!t) throw bad("Table not found", 404);
  return t;
}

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
  };
}

const seed = () => randomBytes(32).toString("hex");

/**
 * Run `fn` against a table's state under a row lock. Time is advanced first
 * (timeouts, new hands). Side effects (stats, payouts) are written in the same
 * transaction; payouts are broadcast on-chain after the response is sent.
 */
export async function withTable<T>(
  tableId: string,
  fn: (s: TableState, cfg: TableConfig, fx: Effects, now: number, tx: Tx) => T | Promise<T>,
): Promise<T> {
  const def = tableDef(tableId);
  const cfg = cfgOf(def);
  const sql = await db();
  const payoutIds: string[] = [];
  const result = await sql.begin(async (tx) => {
    const [row] = await tx<{ state: TableState }[]>`select state from poker_tables where id = ${tableId} for update`;
    if (!row) throw bad("Table not found", 404);
    const s = row.state;
    const now = Date.now();
    const fx = newEffects();
    tick(s, cfg, now, fx, seed);
    const out = await fn(s, cfg, fx, now, tx);
    tick(s, cfg, now, fx, seed);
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
    await tx`insert into hands (table_id, hand_no, seed, seed_hash, board, pot, players)
             values (${def.id}, ${h.handNo}, ${h.seed}, ${h.seedHash}, ${h.board}, ${h.pot}, ${tx.json(h.players as never)})`;
    for (const p of h.players) {
      const net = p.won - p.contributed;
      const wonHand = p.won > 0;
      const xp =
        XP.handPlayed + (wonHand ? XP.handWon + Math.min(XP.maxPotBonus, Math.floor((p.won / 1e6) * XP.perDollarWon)) : 0);
      const [u] = await tx<Pick<UserRow, "xp" | "hands_played" | "hands_won" | "badges">[]>`
        update users set
          hands_played = hands_played + 1,
          hands_won = hands_won + ${wonHand ? 1 : 0},
          net_profit = net_profit + ${net},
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
 * (no pot-size bonus) and are kept in hand history.
 */
async function applyFreeEffects(tx: Tx, def: TableDef, s: TableState, fx: Effects) {
  for (const p of fx.payouts) {
    if (p.amount > 0) await tx`update users set play_chips = play_chips + ${p.amount} where id = ${p.userId}`;
  }
  for (const h of fx.hands) {
    await tx`insert into hands (table_id, hand_no, seed, seed_hash, board, pot, players)
             values (${def.id}, ${h.handNo}, ${h.seed}, ${h.seedHash}, ${h.board}, ${h.pot}, ${tx.json(h.players as never)})`;
    for (const p of h.players) {
      const xp = XP.handPlayed + (p.won > 0 ? XP.handWon : 0);
      const [u] = await tx<{ xp: number }[]>`update users set xp = xp + ${xp} where id = ${p.userId} returning xp`;
      const seat = s.seats.find((x) => x && x.userId === p.userId);
      if (u && seat) seat.level = levelFromXp(u.xp);
    }
  }
}

/** Sit down at a free-chip table: chips leave the chip balance and you're seated in one step. */
export async function freeBuyIn(u: UserRow & { username: string; wallet: string }, tableId: string, seatIdx: number, amount: number) {
  const def = tableDef(tableId);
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
  const def = tableDef(tableId);
  const cfg = cfgOf(def);
  const sql = await db();
  const [row] = await sql<{ state: TableState; next_tick: Date | null }[]>`select state, next_tick from poker_tables where id = ${tableId}`;
  if (!row) throw bad("Table not found", 404);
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
    if (!TABLES.find((t) => t.id === id)) continue;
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
  const rows = await sql<{ id: string; state: TableState }[]>`select id, state from poker_tables`;
  return TABLES.map((t) => {
    const s = rows.find((r) => r.id === t.id)?.state;
    const seated = s ? s.seats.filter((x) => x && x.status !== "reserved") : [];
    return {
      ...t,
      players: seated.length,
      seats: s ? s.seats.map((x) => (x && x.status !== "reserved" ? { username: x.username, avatar: x.avatar, level: x.level } : null)) : [],
      inPlay: seated.reduce((a, x) => a + (x ? x.stack + (["preflop", "flop", "turn", "river"].includes(s!.phase) ? x.contributed : 0) : 0), 0),
      phase: s?.phase ?? "waiting",
      handNo: s?.handNo ?? 0,
    };
  });
}
