import { PublicKey, SystemProgram, Transaction, VersionedTransaction } from "@solana/web3.js";
import { bad, handle, ok } from "@/lib/api";
import { cleanupPrivate, tickDueTables } from "@/lib/game";
import { reconcile } from "@/lib/payments";
import { db } from "@/lib/db";
import { buildUserTx, connection, escrow } from "@/lib/solana";
import { depositIxs, loadReserve, redeemIxs, reserveBlocked, supplyApy, usdcToCtokens } from "@/lib/earn";
import { USDC_MINT } from "@/lib/config";

/** An on-curve wallet with >= minUi USDC, taken from the reserve's recent activity. */
async function recentUsdcHolder(reserve: PublicKey, minUi = 5) {
  const conn = connection();
  const sigs = await conn.getSignaturesForAddress(reserve, { limit: 25 }, "confirmed");
  for (const sig of sigs.filter((x) => !x.err).slice(0, 12)) {
    const tx = await conn.getParsedTransaction(sig.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }).catch(() => null);
    for (const b of tx?.meta?.postTokenBalances ?? []) {
      if (b.mint !== USDC_MINT || !b.owner || (b.uiTokenAmount.uiAmount ?? 0) < minUi) continue;
      const pk = new PublicKey(b.owner);
      if (PublicKey.isOnCurve(pk.toBytes())) return pk;
    }
  }
  throw new Error("no recent USDC holder found");
}

async function simulate(b64: string) {
  const tx = Transaction.from(Buffer.from(b64, "base64"));
  const v = new VersionedTransaction(tx.compileMessage());
  const r = await connection().simulateTransaction(v, { sigVerify: false, replaceRecentBlockhash: true });
  return { err: r.value.err, units: r.value.unitsConsumed, logs: (r.value.logs || []).filter((l) => !l.includes("ComputeBudget")).slice(-14) };
}

export const GET = handle(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw bad("Unauthorized", 401);
  if (new URL(req.url).searchParams.get("selftest") === "sign") {
    // Ask the escrow signer to sign a no-op transaction. Nothing is broadcast.
    const e = await escrow();
    const { blockhash, lastValidBlockHeight } = await connection().getLatestBlockhash();
    const tx = new Transaction({ feePayer: e.address, blockhash, lastValidBlockHeight }).add(
      SystemProgram.transfer({ fromPubkey: e.address, toPubkey: e.address, lamports: 0 }),
    );
    const signed = await e.sign(tx);
    return ok({ signer: e.kind, escrow: e.address.toBase58(), signatureValid: signed.verifySignatures() });
  }
  if (new URL(req.url).searchParams.get("selftest") === "earnlog") {
    // Recent savings moves and why any failed (admin only).
    const sql = await db();
    const rows = await sql`
      select e.kind, e.amount, e.status, e.error, e.created_at, u.wallet
      from earn_txs e join users u on u.id = e.user_id order by e.created_at desc limit 15`;
    return ok({ rows });
  }
  if (new URL(req.url).searchParams.get("selftest") === "earn") {
    // Read the Kamino reserve; with part=roundtrip also simulate (never send) a deposit + redeem.
    const e = await escrow();
    const r = await loadReserve(0);
    const out: Record<string, unknown> = {
      reserve: {
        address: r.address.toBase58(),
        status: r.status,
        blockCtokenUsage: r.blockCtokenUsage,
        blocked: reserveBlocked(r),
        apy: supplyApy(r),
        totalSupply: r.totalSupply / 1e6,
        borrowed: r.borrowed / 1e6,
        collateralMint: r.collateralMint.toBase58(),
        tokenProgram: r.liquidityTokenProgram.toBase58(),
        curve: r.curve,
        take: r.protocolTakeRatePct,
        oracles: Object.fromEntries(Object.entries(r.oracles).map(([k, v]) => [k, v?.toBase58() ?? null])),
      },
    };
    const part = new URL(req.url).searchParams.get("part");
    const owner = new URL(req.url).searchParams.get("owner");
    if (part === "roundtrip")
      try {
        // deposit 1 USDC and redeem ~99% of the kUSDC it mints, in one simulated transaction
        const h = owner ? new PublicKey(owner) : await recentUsdcHolder(r.address);
        const amt = BigInt(Math.max(1, Number(new URL(req.url).searchParams.get("amount") ?? 1_000_000)));
        const minted = usdcToCtokens(r, amt) - BigInt(2);
        const back = (minted * BigInt(99)) / BigInt(100);
        const ixs = [...(await depositIxs(h, e.address, amt)), ...(await redeemIxs(h, e.address, back, 1))];
        const t = await buildUserTx(ixs, 400_000);
        out.roundtrip = { owner: h.toBase58(), minted: minted.toString(), redeem: back.toString(), ...(await simulate(t.transaction)) };
      } catch (err) {
        out.roundtrip = { error: (err as Error).message };
      }
    return ok(out);
  }
  await tickDueTables();
  await reconcile(true);
  await cleanupPrivate().catch((e) => console.error("cleanup rooms", e));
  return ok({ ok: true });
});
