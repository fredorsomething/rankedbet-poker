/**
 * The player's side of the shuffle, run automatically in their browser: seal a random number for the
 * next shuffle, and open it once the server has published the locked list with that number on it.
 * What the browser saw is kept, so the Fairness page can check the server didn't change it later.
 */
import type { TableView } from "./poker/engine";
import { sha256Text, toHex, type Seen } from "./poker/fairCheck";

type Num = { hash: string; seed: string };
type Store = { cur?: Num; next?: Num; hands: Record<string, Seen> };
export type ShuffleState = Pick<TableView, "shuffle" | "needHash">;
type Api = <T>(path: string, init: { method: string; json: unknown }) => Promise<T>;

const KEEP = 60; // hands remembered per table
const key = (table: string) => `rb:shuffle:${table}`;
const memory = new Map<string, Store>(); // when the browser blocks storage

function read(table: string): Store {
  try {
    const v = JSON.parse(localStorage.getItem(key(table)) || "null") as Store | null;
    if (v?.hands) return v;
  } catch {}
  return memory.get(table) ?? { hands: {} };
}
function write(table: string, s: Store) {
  const old = Object.keys(s.hands).sort((a, b) => Number(b) - Number(a));
  for (const k of old.slice(KEEP)) delete s.hands[k];
  memory.set(table, s);
  try {
    localStorage.setItem(key(table), JSON.stringify(s));
  } catch {}
}

async function newNumber(): Promise<Num> {
  const seed = toHex(crypto.getRandomValues(new Uint8Array(32)));
  return { seed, hash: await sha256Text(seed) };
}

export const seenHand = (table: string, hand: number): Seen | null => read(table).hands[hand] ?? null;

const busy = new Set<string>();

/** Do whatever the shuffle needs from this player right now. Returns the fresh table if anything was sent. */
export async function takePart(api: Api, table: string, v: ShuffleState): Promise<TableView | null> {
  if (busy.has(table)) return null;
  const lock = v.shuffle;
  const mine = lock?.players.find((p) => p.mine);
  const s = read(table);
  // only open a number we sealed, and only once it's on the published list
  const open = mine && !mine.opened ? [s.cur, s.next].find((x) => x?.hash === mine.hash) : undefined;
  if (!open && !v.needHash) return null;
  busy.add(table);
  try {
    if (open && lock && mine) {
      if (open === s.next) {
        s.cur = open;
        s.next = undefined;
      }
      const was = s.hands[lock.hand];
      s.hands[lock.hand] = {
        root: lock.root,
        sealed: lock.players.map((p) => [p.name, p.hash]),
        name: mine.name,
        seed: open.seed,
        restarts: was ? was.restarts + (was.root === lock.root ? 0 : 1) : 0,
      };
    }
    s.next ??= await newNumber();
    write(table, s);
    const json = { nextHash: s.next.hash, ...(open && lock ? { hand: lock.hand, seed: open.seed } : {}) };
    return (await api<{ view: TableView }>(`/api/tables/${table}/shuffle`, { method: "POST", json })).view;
  } catch {
    return null; // tried again on the next poll; the hand goes ahead without us if we're too late
  } finally {
    busy.delete(table);
  }
}
