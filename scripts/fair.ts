// Plays hands with players taking part in the shuffle, then checks every hand the way the browser does.
import { createHash, randomBytes } from "crypto";
import { act, emptyState, legalActions, newEffects, newSeat, tick, viewFor, type TableConfig } from "../src/lib/poker/engine";
import { openNumber, proofOf, type Proof } from "../src/lib/poker/fair";
import { checkHand, type Seen } from "../src/lib/poker/fairCheck";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const rnd = () => randomBytes(32).toString("hex");
let pass = 0;
const fails: string[] = [];
const ok = (c: boolean, m: string) => (c ? pass++ : fails.push(m));

async function main() {
  const HANDS = Number(process.argv[2] || 400);
  let hands = 0,
    withLate = 0,
    shownCards = 0;
  const firstCard = new Map<string, number>();
  for (let game = 0; hands < HANDS; game++) {
    const plo = game % 2 === 1;
    const n = 2 + (game % 5);
    const cfg: TableConfig = { sb: 10, bb: 20, maxSeats: 6, minBuyin: 400, maxBuyin: 2000, actionMs: 20000, game: plo ? "plo" : "nlh" };
    const s = emptyState(6);
    let now = 1_000_000;
    const nums: Record<string, Record<string, string>> = {}; // player -> hash -> number
    const seen = new Map<number, Seen>(); // what u0's browser saw
    for (let i = 0; i < n; i++) {
      s.seats[i] = newSeat({ userId: "u" + i, username: "p" + i, avatar: "", level: 1, wallet: "w", now, reservedUntil: 0 });
      s.seats[i]!.status = "active";
      s.seats[i]!.stack = 2000;
      nums["u" + i] = {};
    }
    const fx = newEffects();
    let done = 0;
    for (let step = 0; step < 900 && s.seats.filter((x) => x && x.stack > 0).length >= 2; step++) {
      now += 400;
      for (const x of s.seats) if (x) x.lastSeen = now;
      tick(s, cfg, now, fx, rnd);
      for (const x of s.seats) {
        if (!x) continue;
        const v = viewFor(s, cfg, x.userId);
        const mine = v.shuffle?.players.find((p) => p.mine);
        // the last player is often offline and never opens their number
        const lazy = x.userId === "u" + (n - 1) && s.handNo % 3 === 0;
        if (v.shuffle && mine && !mine.opened && !lazy) {
          const seed = nums[x.userId][mine.hash];
          if (x.userId === "u0")
            seen.set(v.shuffle.hand, { root: v.shuffle.root, sealed: v.shuffle.players.map((p) => [p.name, p.hash]), name: x.username, seed, restarts: 0 });
          ok(!openNumber(s.lock!, x.userId, rnd()), "a different number was accepted");
          ok(openNumber(s.lock!, x.userId, seed), "the sealed number was refused");
        }
        if (v.needHash) {
          const seed = rnd();
          nums[x.userId][sha(seed)] = seed;
          x.nextHash = sha(seed);
        }
        const json = JSON.stringify(v);
        for (const secret of [s.seed, s.lock?.seed, ...(s.lock?.players.map((p) => p.seed) ?? [])])
          if (secret && json.includes(secret)) fails.push("a secret reached a client");
      }
      if (s.toAct !== null) {
        const L = legalActions(s, cfg, s.toAct)!;
        const r = Math.random();
        const a = r < 0.2 ? (L.canCheck ? "check" : "fold") : r < 0.88 ? (L.canCheck ? "check" : "call") : L.canRaise ? "raise" : L.canCheck ? "check" : "call";
        act(s, cfg, s.toAct, a, a === "raise" ? L.minRaiseTo : 0, now, fx);
      }
      for (; done < fx.hands.length; done++) {
        const h = fx.hands[done];
        hands++;
        const show = h.players.filter((p) => p.hole && (p.shown || p.userId === "u0")).map((p) => ({ userId: p.userId, hole: p.hole! }));
        const proof = JSON.parse(JSON.stringify(proofOf(h.seed, h.fair!, h.board, show))) as Proof;
        const mySeen = seen.get(h.handNo) ?? null;
        const res = await checkHand(proof, h.seedHash, h.board, mySeen);
        ok(
          res.every((c) => c.ok !== false),
          `hand ${h.handNo}: ${JSON.stringify(res)}`,
        );
        if (h.handNo > 1) ok(!!mySeen && h.fair!.players.length > 0, `hand ${h.handNo}: no player numbers`);
        if (h.fair!.players.some((p) => !p.seed)) withLate++;
        shownCards += proof.cards.length;
        const text = JSON.stringify(proof);
        ok(!text.includes(h.seed), "the seed is in the proof");
        for (const p of h.players)
          if (p.hole && !p.shown && p.userId !== "u0") for (const c of p.hole) ok(!text.includes(`"${c}"`), "a folded card is in the proof");
        const c0 = h.players[0].hole![0];
        firstCard.set(c0, (firstCard.get(c0) ?? 0) + 1);

        // tampering must be caught
        const caught = async (what: string, f: (p: Proof) => void, board = h.board) => {
          const p = JSON.parse(text) as Proof;
          f(p);
          ok(
            (await checkHand(p, h.seedHash, board, mySeen)).some((c) => c.ok === false),
            `not caught: ${what}`,
          );
        };
        if (proof.cards.length) {
          await caught("swapped card", (p) => (p.cards[0].card = p.cards[0].card === "As" ? "Kd" : "As"));
          await caught("moved card", (p) => (p.cards[0].pos = (p.cards[0].pos + 1) % 52));
        }
        await caught("resealed deck", (p) => (p.hashes[7] = rnd()));
        if (h.board.length) await caught("different board", () => {}, [...h.board.slice(1), h.board[0]]);
        const opened = proof.players.findIndex((p) => p.seed);
        if (opened >= 0) await caught("changed player number", (p) => (p.players[opened].seed = rnd()));
        if (opened >= 0 && proof.cards.length) await caught("dropped player", (p) => void p.players.splice(opened, 1));
      }
    }
  }
  console.log(`${hands} hands, ${withLate} with a late player, ${shownCards} cards opened, ${firstCard.size}/52 cards seen as a first card`);
  console.log(`${pass} checks passed, ${fails.length} failed`, [...new Set(fails)].slice(0, 8));
  process.exit(fails.length ? 1 : 0);
}
void main();
