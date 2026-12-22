import "server-only";
import { db, type UserRow } from "./db";
import { bad } from "./api";
import { verifyPrivyToken, embeddedSolanaWallet } from "./privy";

export async function authUserId(req: Request): Promise<string | null> {
  const h = req.headers.get("authorization");
  if (!h?.startsWith("Bearer ")) return null;
  try {
    return await verifyPrivyToken(h.slice(7));
  } catch {
    return null;
  }
}

/** Verified user row; creates it on first sight and back-fills the embedded wallet. */
export async function requireUser(req: Request): Promise<UserRow> {
  const id = await authUserId(req);
  if (!id) throw bad("Sign in required", 401);
  const sql = await db();
  let [u] = await sql<UserRow[]>`select * from users where id = ${id}`;
  if (!u) {
    [u] = await sql<UserRow[]>`insert into users (id) values (${id}) on conflict (id) do update set last_seen = now() returning *`;
    if (u.seq <= 100) {
      [u] = await sql<UserRow[]>`update users set badges = array_append(badges, 'og') where id = ${id} and not ('og' = any(badges)) returning *`.then((r) =>
        r.length ? r : [u],
      );
    }
  }
  if (!u.wallet) {
    const w = await embeddedSolanaWallet(id).catch(() => null);
    if (w) [u] = await sql<UserRow[]>`update users set wallet = ${w} where id = ${id} returning *`;
  }
  return u;
}

export function requireProfile(u: UserRow) {
  if (!u.username) throw bad("Pick a username first");
  if (!u.wallet) throw bad("Your wallet is still being created. Refresh in a moment.");
  return u as UserRow & { username: string; wallet: string };
}

export function isOwner(username: string | null) {
  if (!username) return false;
  const owners = (process.env.OWNER_USERNAMES || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return owners.includes(username.toLowerCase());
}
