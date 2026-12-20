import { bad, body, handle, ok } from "@/lib/api";
import { authUserId, isOwner, requireProfile, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { levelFromXp } from "@/lib/progression";

type Row = { id: number; body: string; created_at: string; username: string; avatar: string; xp: number; badges: string[]; kind: string; meta: Record<string, unknown> | null };

const shape = (r: Row) => ({
  id: Number(r.id),
  body: r.body,
  at: r.created_at,
  username: r.username,
  avatar: r.avatar,
  level: levelFromXp(r.xp),
  badges: r.badges,
  owner: isOwner(r.username),
  kind: r.kind,
  meta: r.meta,
});

export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  const afterId = Number(url.searchParams.get("after") || 0);
  const sql = await db();
  const rows = afterId
    ? await sql<Row[]>`select c.id, c.body, c.created_at, c.kind, c.meta, u.username, u.avatar, u.xp, u.badges from chat c join users u on u.id = c.user_id where c.id > ${afterId} order by c.id asc limit 100`
    : await sql<Row[]>`select * from (select c.id, c.body, c.created_at, c.kind, c.meta, u.username, u.avatar, u.xp, u.badges from chat c join users u on u.id = c.user_id order by c.id desc limit 60) t order by id asc`;
  const uid = await authUserId(req);
  if (uid) await sql`update users set last_seen = now() where id = ${uid} and last_seen < now() - interval '60 seconds'`;
  return ok({ messages: rows.map(shape) });
});

export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ body: string }>(req);
  const text = String(b.body || "").replace(/\s+/g, " ").trim();
  if (!text) throw bad("Empty message");
  if (text.length > 200) throw bad("Max 200 characters");
  const sql = await db();
  const [recent] = await sql`select 1 from chat where user_id = ${u.id} and created_at > now() - interval '1.5 seconds'`;
  if (recent) throw bad("Slow down", 429);
  await sql`insert into chat (body, user_id) values (${text}, ${u.id})`;
  await sql`update users set chat_count = chat_count + 1, last_seen = now(),
    badges = case when chat_count + 1 >= 100 and not ('chatterbox' = any(badges)) then badges || '{chatterbox}'::text[] else badges end
    where id = ${u.id}`;
  return ok({ ok: true });
});
