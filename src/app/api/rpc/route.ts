import { RPC_URL } from "@/lib/solana";

/**
 * Read-only Solana RPC for the browser. The embedded wallet calls this to price and preview the
 * transactions players sign (the public endpoint refuses browser requests). It forwards a short
 * list of read methods to our RPC provider, so the provider key never reaches the browser.
 * Nothing is broadcast from here: signed transactions go to our own API, which sends them.
 */
const ALLOWED = new Set([
  "getLatestBlockhash",
  "isBlockhashValid",
  "getFeeForMessage",
  "getRecentPrioritizationFees",
  "simulateTransaction",
  "getAccountInfo",
  "getMultipleAccounts",
  "getBalance",
  "getTokenAccountBalance",
  "getTokenAccountsByOwner",
  "getMinimumBalanceForRentExemption",
  "getSignatureStatuses",
  "getBlockHeight",
  "getSlot",
  "getEpochInfo",
  "getGenesisHash",
  "getVersion",
  "getHealth",
]);
const MAX_BATCH = 10;
const PER_MINUTE = 120;

// per-IP budget, per server instance
const hits = new Map<string, { at: number; n: number }>();
function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) {
    hits.set(ip, { at: now, n: 1 });
    if (hits.size > 5000) hits.delete(hits.keys().next().value!);
    return false;
  }
  return ++h.n > PER_MINUTE;
}

const fail = (status: number, message: string) => Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message } }, { status });

type Call = { jsonrpc?: string; id?: unknown; method?: unknown; params?: unknown };

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) return fail(403, "Origin not allowed");
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  if (limited(ip)) return fail(429, "Too many requests");

  let body: Call | Call[];
  try {
    body = await req.json();
  } catch {
    return fail(400, "Invalid JSON");
  }
  const calls = Array.isArray(body) ? body : [body];
  if (!calls.length || calls.length > MAX_BATCH) return fail(400, "Batch too large");
  if (calls.some((c) => typeof c?.method !== "string" || !ALLOWED.has(c.method))) return fail(403, "Method not allowed");

  const r = await fetch(RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
