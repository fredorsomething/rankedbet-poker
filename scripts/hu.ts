import { emptyState, newSeat, tick, act, newEffects, type TableConfig } from "../src/lib/poker/engine";
const cfg: TableConfig = { sb: 10, bb: 20, maxSeats: 2, minBuyin: 400, maxBuyin: 2000, actionMs: 20000 };
const s = emptyState(2); const now = 1000; const fx = newEffects();
for (let i = 0; i < 2; i++) { const x = newSeat({ userId: "u"+i, username: "p"+i, avatar: "", level: 1, wallet: "", now, reservedUntil: 0 }); x.status = "active"; x.stack = 1000; s.seats[i] = x; }
tick(s, cfg, now, fx, () => "seed");
tick(s, cfg, now + 2000, fx, () => "seed"); // no player numbers arrive, so the deal waits this long
console.log("button", s.button, "sb", s.sbSeat, "bb", s.bbSeat, "toAct", s.toAct, "phase", s.phase);
act(s, cfg, s.toAct!, "call", 0, now, fx); console.log("after SB call toAct", s.toAct, s.phase);
act(s, cfg, s.toAct!, "check", 0, now, fx); console.log("after BB check", s.phase, "toAct", s.toAct, "board", s.board);
act(s, cfg, s.toAct!, "allin", 0, now, fx); act(s, cfg, s.toAct!, "call", 0, now, fx);
console.log(s.phase, s.board, s.winners, s.seats.map(x => x!.stack));
