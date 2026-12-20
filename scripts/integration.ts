// Drives the real server modules against a local Postgres (no chain / Privy).
import { db } from "../src/lib/db";
import { withTable, playerAction, leaveTable, readTable, lobby, setSitout } from "../src/lib/game";
import { GET as leaderboard } from "../src/app/api/leaderboard/route";
import { GET as chatGet } from "../src/app/api/chat/route";
import { GET as lobbyGet } from "../src/app/api/lobby/route";
import type { Action } from "../src/lib/poker/engine";

async function main() {
  const sql = await db();
  await sql`truncate payouts, deposits, withdrawals, hands, chat, users cascade`;
  await sql`update poker_tables set state = jsonb_set(state, '{seats}', '[null,null,null,null,null,null]'::jsonb), next_tick = null where id = 'rookie-1'`;
  const users = ["alice", "bob", "carol"];
  for (const [i, u] of users.entries()) {
    await sql`insert into users (id, username, wallet, avatar) values (${"did:" + u}, ${u}, ${"Wallet" + i}, '🦈')`;
  }
  await sql`insert into chat (user_id, body) values ('did:alice', 'gm')`;
  // seat players directly (as if their deposits confirmed)
  await withTable("rookie-1", (s, _c, _fx, now) => {
    users.forEach((u, i) => {
      s.seats[i * 2] = {
        userId: "did:" + u, username: u, avatar: "🦈", level: 1, wallet: "Wallet" + i, status: "active", reservedUntil: null, leaving: false,
        stack: 2_000_000, inHand: false, folded: false, allIn: false, acted: false, bet: 0, contributed: 0, hole: null, shown: false,
        lastAction: null, timeouts: 0, lastSeen: now, sitoutSince: null, sitoutReason: null,
      };
    });
  });
  let hands = 0;
  for (let step = 0; step < 200 && hands < 15; step++) {
    const r = await readTable("rookie-1", "did:alice");
    const v = r.view;
    // keep everyone "seen"
    await withTable("rookie-1", (s, _c, _fx, now) => s.seats.forEach((x) => x && (x.lastSeen = now)));
    if (v.toAct === null) {
      // wait out showdown delay by rewinding the deadline
      await withTable("rookie-1", (s) => { if (s.deadline) s.deadline = Date.now() - 1; });
      continue;
    }
    const seat = v.seats[v.toAct]!;
    const me = await readTable("rookie-1", seat.userId);
    const L = me.view.legal!;
    const roll = Math.random();
    let a: Action = L.canCheck ? "check" : "call", amt = 0;
    if (roll < 0.15) a = "fold";
    else if (roll < 0.3 && L.canRaise) { a = "raise"; amt = L.minRaiseTo; }
    const before = v.handNo;
    await playerAction(seat.userId, "rookie-1", a, amt);
    const after = (await readTable("rookie-1", null)).view;
    if (after.phase === "complete" || after.handNo !== before) hands++;
  }
  await setSitout("did:bob", "rookie-1", true);
  const left = await leaveTable("did:carol", "rookie-1");
  console.log("carol cashed out (now or after hand):", left.cashedOut);
  const users2 = await sql`select username, hands_played, hands_won, net_profit, xp, badges from users order by username`;
  console.table(users2);
  const [{ n }] = await sql`select count(*)::int n from hands`;
  const pays = await sql`select user_id, amount, reason, status from payouts`;
  console.log("hands recorded:", n, "payouts:", pays);
  const net = users2.reduce((a, u) => a + Number(u.net_profit), 0);
  console.log("sum of net profit (must be 0 with no rake):", net);
  const lb = await (await leaderboard(new Request("http://x/api/leaderboard?by=profit"))).json();
  console.log("leaderboard top:", lb.rows?.map((r: { username: string; netProfit: number }) => `${r.username}:${r.netProfit}`));
  const chat = await (await chatGet(new Request("http://x/api/chat"))).json();
  console.log("chat:", chat.messages?.map((m: { username: string; body: string; level: number }) => `${m.username}(${m.level}): ${m.body}`));
  const lob = await (await lobbyGet()).json();
  console.log("lobby rookie-1:", lob.tables?.find((t: { id: string }) => t.id === "rookie-1"), "online", lob.online);
  console.log((await lobby()).length, "tables");
  await new Promise((r) => setTimeout(r, 1500));
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
