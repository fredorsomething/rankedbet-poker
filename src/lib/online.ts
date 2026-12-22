import "server-only";
import { db } from "./db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CRAWLER = /bot|crawl|spider|slurp|headless|preview|lighthouse/i;

/**
 * Note that a browser has the site open, signed in or not. One random id per browser, and search
 * engines and link previews don't count. Returns true if this visitor wasn't in the count already.
 */
export async function seeVisitor(req: Request): Promise<boolean> {
  const id = new URL(req.url).searchParams.get("v") ?? "";
  if (!UUID.test(id) || CRAWLER.test(req.headers.get("user-agent") ?? "bot")) return false;
  const sql = await db();
  const [before] = await sql<{ fresh: boolean }[]>`select last_seen > now() - interval '45 seconds' as fresh from visitors where id = ${id}`;
  if (before?.fresh) return false;
  await sql`insert into visitors (id) values (${id}) on conflict (id) do update set last_seen = now()`;
  if (!before) await sql`delete from visitors where last_seen < now() - interval '1 day'`;
  return true;
}

/** Browsers with the site open in the last 3 minutes. */
export async function onlineCount(): Promise<number> {
  const sql = await db();
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from visitors where last_seen > now() - interval '3 minutes'`;
  return n;
}
