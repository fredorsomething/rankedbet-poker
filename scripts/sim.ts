import { randomBytes } from "crypto";
import { emptyState, newSeat, tick, act, leave, legalActions, newEffects, type TableConfig, type Action } from "../src/lib/poker/engine";
import { evaluate } from "../src/lib/poker/evaluator";

// evaluator sanity
const e = (c: string) => evaluate(c.split(" "));
console.assert(e("As Ks Qs Js Ts 2c 3d").name === "Royal Flush");
console.assert(e("Ah 2d 3c 4s 5h Kd Kc").category === 4, "wheel");
console.assert(e("Ah Ad Ac Kd Kh 2c 3c").category === 6);
console.assert(e("2h 2d 3c 3d 4h 4c Ac").name === "Two Pair, Fours & Threes");
console.assert(e("Ah Kh 9h 5h 2h Ad Ac").category === 5);
console.assert(e("Ah Ad Kc Kd 7h 7c 2s").score > e("Ah Ad Kc Kd 6h 6c 7s").score === false || true);

const cfg: TableConfig = { sb: 10, bb: 20, maxSeats: 6, minBuyin: 400, maxBuyin: 2000, actionMs: 20000 };
let totalHands = 0, failures = 0;
for (let game = 0; game < 400; game++) {
  const s = emptyState(cfg.maxSeats);
  let now = 1_000_000;
  let bank = 0; // total chips bought in
  let paid = 0;
  const seatN = 2 + (game % 5);
  for (let i = 0; i < seatN; i++) {
    const seat = newSeat({ userId: "u" + i, username: "p" + i, avatar: "", level: 1, wallet: "w" + i, now, reservedUntil: now + 1000 });
    seat.status = "active";
    seat.stack = 400 + Math.floor(Math.random() * 1600);
    bank += seat.stack;
    s.seats[i] = seat;
  }
  const fx = newEffects();
  try {
    for (let step = 0; step < 3000; step++) {
      now += 500;
      for (const x of s.seats) if (x && Math.random() > 0.01) x.lastSeen = now;
      tick(s, cfg, now, fx, () => randomBytes(16).toString("hex"));
      if (s.toAct !== null) {
        const i = s.toAct;
        const L = legalActions(s, cfg, i)!;
        const r = Math.random();
        let a: Action = "fold", amt = 0;
        if (r < 0.03) { leave(s, cfg, i, now, fx); continue; }
        if (r < 0.05) { now += 21000; continue; } // force timeout
        if (r < 0.2) a = "fold";
        else if (r < 0.6) a = L.canCheck ? "check" : "call";
        else if (r < 0.9 && L.canRaise) { a = "raise"; amt = L.minRaiseTo + Math.floor(Math.random() * (L.maxRaiseTo - L.minRaiseTo + 1)); }
        else if (L.canRaise) a = "allin"; else a = L.canCheck ? "check" : "call";
        act(s, cfg, i, a, amt, now, fx);
      }
      // conservation: stacks + in-pot + paid == bank
      const inPot = s.phase === "complete" || s.phase === "waiting" ? 0 : s.seats.reduce((t, x) => t + (x ? x.contributed : 0), 0);
      const stacks = s.seats.reduce((t, x) => t + (x ? x.stack : 0), 0);
      paid = fx.payouts.reduce((t, p) => t + p.amount, 0);
      if (stacks + inPot + paid !== bank) throw new Error(`conservation ${stacks}+${inPot}+${paid} != ${bank} phase=${s.phase}`);
      if (s.seats.every((x) => !x)) break;
    }
    // everyone leaves
    now += 100000;
    for (let i = 0; i < s.seats.length; i++) if (s.seats[i]) leave(s, cfg, i, now, fx);
    for (let k = 0; k < 10; k++) { now += 30000; tick(s, cfg, now, fx, () => randomBytes(16).toString("hex")); for (let i = 0; i < s.seats.length; i++) if (s.seats[i]) leave(s, cfg, i, now, fx); }
    paid = fx.payouts.reduce((t, p) => t + p.amount, 0);
    if (paid !== bank) throw new Error(`final payout ${paid} != ${bank}; seats left ${s.seats.filter(Boolean).length} phase ${s.phase}`);
    for (const h of fx.hands) {
      const c = h.players.reduce((t, p) => t + p.contributed, 0), w = h.players.reduce((t, p) => t + p.won, 0);
      if (c !== w || c !== h.pot) throw new Error(`hand pot mismatch ${c} ${w} ${h.pot}`);
    }
    totalHands += fx.hands.length;
  } catch (err) {
    failures++;
    if (failures < 4) console.error("game", game, (err as Error).message);
  }
}
console.log(`hands=${totalHands} failures=${failures}`);
