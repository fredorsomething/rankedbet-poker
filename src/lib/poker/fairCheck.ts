/** Checks a hand's shuffle in the browser, without trusting the server. Mirrors fair.ts using WebCrypto. */
import type { Proof } from "./fair";

export async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256Text = async (s: string) => toHex(await sha256(s));

/** Fisher-Yates where the j-th random number is the first 6 bytes of sha256("seed:j"). */
async function order(seed: string): Promise<number[]> {
  const a = Array.from({ length: 52 }, (_, i) => i);
  let counter = 0;
  const rand = async (max: number) => {
    const limit = Math.floor(2 ** 48 / max) * max;
    for (;;) {
      const h = await sha256(`${seed}:${counter++}`);
      const n = h[0] * 2 ** 40 + h[1] * 2 ** 32 + h[2] * 2 ** 24 + h[3] * 2 ** 16 + h[4] * 2 ** 8 + h[5];
      if (n < limit) return n % max;
    }
  };
  for (let i = 51; i > 0; i--) {
    const j = await rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** What this browser saw and sent before the cards were dealt. */
export type Seen = { root: string; sealed: [string, string][]; name: string; seed: string; restarts: number };
export type Check = { ok: boolean | null; text: string };

export async function checkHand(p: Proof, published: string, board: string[], seen: Seen | null): Promise<Check[]> {
  const out: Check[] = [];
  const sealed = p.hashes.length === 52 && p.root === published && (await sha256Text(p.hashes.join(""))) === published;
  out.push({ ok: sealed, text: "The 52 sealed cards match the fingerprint published before the deal" });

  let numbers = true;
  for (const x of p.players) if (x.seed !== null && (await sha256Text(x.seed)) !== x.hash) numbers = false;
  const opened = p.players.filter((x) => x.seed !== null).map((x) => x.name);
  const late = p.players.filter((x) => x.seed === null).map((x) => x.name);
  if (p.players.length) out.push({ ok: numbers, text: `Every player's number matches what they sealed${opened.length ? ` (${opened.join(", ")})` : ""}` });
  if (late.length) out.push({ ok: null, text: `Didn't open their number in time: ${late.join(", ")}` });
  if (!opened.length) out.push({ ok: null, text: "No player numbers were mixed into this shuffle" });

  // re-deal: work out which sealed card belongs in each spot and open it
  const deal = await order(await sha256Text([p.root, ...p.players.map((x) => `${x.name}=${x.seed ?? "none"}`)].join("|")));
  const n = p.dealt.length;
  let cards = p.cards.filter((c) => c.at === "board").length === board.length;
  for (const c of p.cards) {
    const seat = c.at === "hand" ? p.dealt.indexOf(c.name) : 0;
    const draw = c.at === "board" ? n * p.holes + c.i : c.i * n + seat;
    if (seat < 0 || (c.at === "board" && board[c.i] !== c.card)) cards = false;
    if (deal[draw] !== c.pos || (await sha256Text(`${c.pos}:${c.card}:${c.salt}`)) !== p.hashes[c.pos]) cards = false;
  }
  out.push({
    ok: p.cards.length ? cards : null,
    text: p.cards.length ? `All ${p.cards.length} cards shown to you were the right sealed cards` : "No cards were shown",
  });

  if (seen) {
    const same = seen.root === p.root && JSON.stringify(seen.sealed) === JSON.stringify(p.players.map((x) => [x.name, x.hash]));
    out.push({ ok: same, text: "This is the shuffle your browser saw before the deal" });
    const mine = p.players.find((x) => x.name === seen.name);
    if (mine?.seed) out.push({ ok: mine.seed === seen.seed, text: "Your random number was used" });
    else out.push({ ok: null, text: "Your random number wasn't used: it didn't reach the table in time" });
    if (seen.restarts) out.push({ ok: null, text: `The shuffle was restarted ${seen.restarts === 1 ? "once" : `${seen.restarts} times`} before this hand` });
  }
  return out;
}
