/**
 * Games against the house, for free chips only: no USDC is ever staked or paid here.
 *
 * Fair play: the server's secret seed for a player's next round is chosen in advance and its sha256 is shown to them.
 * Their browser then sends its own random number with the bet. sha256("server seed:player number") decides the round, so
 * neither side can steer it. The server seed is revealed when the round ends (src/lib/house/check.ts re-does the maths).
 */
import "server-only";
import { randomBytes, randomUUID } from "crypto";
import type postgres from "postgres";
import { bad } from "../api";
import { CHIP } from "../config";
import { db } from "../db";
import { numberFromSeed, sha256Hex, shuffleFromSeed } from "../poker/cards";
import { MAX_BET, MIN_BET, actBj, bjActions, bjPayout, bjStaked, bjView, dealBj, shoe, type BjAction, type BjState, type BjView } from "./blackjack";
import { ROLLS, caseById, prizeOf, tierOf } from "./cases";

type Tx = postgres.TransactionSql;
type Start = { hash: string; clientSeed: string };
type CaseState = { case: string; roll: number; tier: number };

export type HouseGame = "blackjack" | "cases";
export type HouseRound = {
  id: string;
  game: HouseGame;
  bet: number;
  payout: number;
  at: string;
  fair: { serverSeed: string; clientSeed: string; hash: string };
  /** blackjack: the final hand. cases: the case, roll and tier. */
  blackjack?: BjView;
  opened?: CaseState;
};
type Row = {
  id: string;
  game: HouseGame;
  bet: number;
  payout: number;
  state: unknown;
  server_seed: string;
  client_seed: string;
  created_at: string;
};

const newSeed = () => randomBytes(32).toString("hex");
const roundSeed = (r: { server_seed: string; client_seed: string }) => sha256Hex(`${r.server_seed}:${r.client_seed}`);

const finished = (r: Row): HouseRound => ({
  id: r.id,
  game: r.game,
  bet: Number(r.bet),
  payout: Number(r.payout),
  at: r.created_at,
  fair: { serverSeed: r.server_seed, clientSeed: r.client_seed, hash: sha256Hex(r.server_seed) },
  ...(r.game === "blackjack" ? { blackjack: bjView(r.state as BjState) } : { opened: r.state as CaseState }),
});

/** The hash of the player's next round, a blackjack hand still being played, and their latest rounds. */
export async function houseState(userId: string, game: HouseGame) {
  const sql = await db();
  await sql`insert into house_seeds (user_id, seed) values (${userId}, ${newSeed()}) on conflict (user_id) do nothing`;
  const [{ seed }] = await sql<{ seed: string }[]>`select seed from house_seeds where user_id = ${userId}`;
  const rows = await sql<(Row & { active: boolean })[]>`
    select * from house_rounds where user_id = ${userId} and game = ${game} order by active desc, created_at desc limit 11`;
  const live = rows.find((r) => r.active);
  return {
    hash: sha256Hex(seed),
    // an unfinished hand never includes its seed
    active: live ? { id: live.id, bet: Number(live.bet), blackjack: bjView(live.state as BjState) } : null,
    recent: rows
      .filter((r) => !r.active)
      .slice(0, 10)
      .map(finished),
  };
}

async function takeChips(tx: Tx, userId: string, amount: number) {
  const [r] = await tx`update users set play_chips = play_chips - ${amount} where id = ${userId} and play_chips >= ${amount} returning 1`;
  if (!r) throw bad("Not enough free chips");
}

async function giveChips(tx: Tx, userId: string, amount: number) {
  const [r] = await tx<{ play_chips: number }[]>`update users set play_chips = play_chips + ${amount} where id = ${userId} returning play_chips`;
  return Number(r.play_chips);
}

/** Use up the seed the player was shown and line up the next one. */
async function takeSeed(tx: Tx, userId: string, start: Start) {
  const [row] = await tx<{ seed: string }[]>`select seed from house_seeds where user_id = ${userId} for update`;
  if (!row || sha256Hex(row.seed) !== start.hash) throw bad("That round was already played. Try again.", 409);
  const next = newSeed();
  await tx`update house_seeds set seed = ${next} where user_id = ${userId}`;
  return { server_seed: row.seed, client_seed: start.clientSeed, nextHash: sha256Hex(next) };
}

export async function openCase(userId: string, caseId: string, start: Start) {
  const c = caseById(caseId);
  if (!c) throw bad("Unknown case");
  const sql = await db();
  return sql.begin(async (tx) => {
    const { nextHash, ...seeds } = await takeSeed(tx, userId, start);
    await takeChips(tx, userId, c.price);
    const roll = numberFromSeed(roundSeed(seeds), ROLLS);
    const tier = tierOf(c, roll);
    const payout = prizeOf(c, tier);
    const [row] = await tx<Row[]>`
      insert into house_rounds (id, user_id, game, bet, payout, state, server_seed, client_seed, active)
      values (${randomUUID()}, ${userId}, 'cases', ${c.price}, ${payout}, ${tx.json({ case: c.id, roll, tier })}, ${seeds.server_seed}, ${seeds.client_seed}, false)
      returning *`;
    return { hash: nextHash, chips: await giveChips(tx, userId, payout), round: finished(row) };
  });
}

/** What the player gets back after a deal or an action: a live hand, or the finished round with its seeds. */
async function saveBj(tx: Tx, userId: string, r: Row, s: BjState) {
  const payout = s.over ? bjPayout(s) : 0;
  const [row] = await tx<Row[]>`
    update house_rounds set state = ${tx.json(s as never)}, bet = ${bjStaked(s)}, payout = ${payout}, active = ${!s.over} where id = ${r.id} returning *`;
  const chips = await giveChips(tx, userId, payout);
  return s.over ? { chips, round: finished(row), active: null } : { chips, round: null, active: { id: r.id, bet: bjStaked(s), blackjack: bjView(s) } };
}

export async function dealBlackjack(userId: string, bet: number, start: Start) {
  if (!Number.isSafeInteger(bet) || bet % CHIP !== 0) throw bad("Bet whole chips");
  if (bet < MIN_BET || bet > MAX_BET) throw bad(`Bets are ${MIN_BET / CHIP} to ${(MAX_BET / CHIP).toLocaleString("en-US")} chips`);
  const sql = await db();
  return sql.begin(async (tx) => {
    // the seed row is locked first, so two deals can't start side by side
    const { nextHash, ...seeds } = await takeSeed(tx, userId, start);
    const [live] = await tx`select 1 from house_rounds where user_id = ${userId} and game = 'blackjack' and active`;
    if (live) throw bad("Finish your current hand first", 409);
    await takeChips(tx, userId, bet);
    const s = dealBj(shuffleFromSeed(shoe(), roundSeed(seeds)), bet);
    const [row] = await tx<Row[]>`
      insert into house_rounds (id, user_id, game, bet, payout, state, server_seed, client_seed, active)
      values (${randomUUID()}, ${userId}, 'blackjack', ${bet}, 0, ${tx.json(s as never)}, ${seeds.server_seed}, ${seeds.client_seed}, true) returning *`;
    return { hash: nextHash, ...(await saveBj(tx, userId, row, s)) };
  });
}

/** `step` is how many cards the player has seen dealt, so a repeated click can't act twice. */
export async function playBlackjack(userId: string, id: string, action: BjAction, step: number) {
  const sql = await db();
  return sql.begin(async (tx) => {
    const [row] = await tx<Row[]>`select * from house_rounds where user_id = ${userId} and game = 'blackjack' and active for update`;
    if (!row || row.id !== id) throw bad("That hand is over", 409);
    const s = row.state as BjState;
    if (s.pos !== step) throw bad("Already done", 409);
    if (!bjActions(s).includes(action)) throw bad("You can't do that now");
    if (action === "double" || action === "split") await takeChips(tx, userId, s.hands[s.turn].bet);
    actBj(s, shuffleFromSeed(shoe(), roundSeed(row)), action);
    return saveBj(tx, userId, row, s);
  });
}
