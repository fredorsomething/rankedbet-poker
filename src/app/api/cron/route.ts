import { PublicKey, SystemProgram, Transaction, VersionedTransaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { bad, handle, ok } from "@/lib/api";
import { tickDueTables } from "@/lib/game";
import { reconcile } from "@/lib/payments";
import { buildUserTx, buildUserTransfer, connection, escrow } from "@/lib/solana";
import { depositIxs, earnPosition, loadReserve, redeemIxs, reserveBlocked, supplyApy } from "@/lib/earn";
import { USDC_MINT } from "@/lib/config";

/** A wallet (on-curve owner of the ATA) that holds a lot of `mint`, for read-only simulations. */
async function bigHolder(mint: PublicKey, skip = 0) {
  const conn = connection();
  let top: Awaited<ReturnType<typeof conn.getTokenLargestAccounts>> | null = null;
  for (let i = 0; i < 6 && !top; i++) {
    top = await conn.getTokenLargestAccounts(mint, "confirmed").catch(async () => {
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      return null;
    });
  }
  if (!top) throw new Error("RPC rate-limited getTokenLargestAccounts");
  let seen = 0;
  for (const t of top.value.slice(0, 20)) {
    const info = await conn.getParsedAccountInfo(t.address, "confirmed");
    const owner = (info.value?.data as { parsed?: { info?: { owner?: string } } })?.parsed?.info?.owner;
    if (!owner) continue;
    const pk = new PublicKey(owner);
    if (!PublicKey.isOnCurve(pk.toBytes())) continue;
    if (!getAssociatedTokenAddressSync(mint, pk, false).equals(t.address)) continue;
    if (seen++ < skip) continue;
    return { owner: pk, amount: Number(t.amount) };
  }
  throw new Error("no suitable holder found");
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
  if (new URL(req.url).searchParams.get("selftest") === "earn") {
    // Read the Kamino reserve and simulate (never send) deposit / redeem / pull-on-buy-in.
    const e = await escrow();
    const r = await loadReserve(0);
    const out: Record<string, unknown> = {
      reserve: {
        address: r.address.toBase58(), status: r.status, blockCtokenUsage: r.blockCtokenUsage, blocked: reserveBlocked(r), apy: supplyApy(r),
        totalSupply: r.totalSupply / 1e6, borrowed: r.borrowed / 1e6, collateralMint: r.collateralMint.toBase58(),
        tokenProgram: r.liquidityTokenProgram.toBase58(), curve: r.curve, take: r.protocolTakeRatePct,
        oracles: Object.fromEntries(Object.entries(r.oracles).map(([k, v]) => [k, v?.toBase58() ?? null])),
      },
    };
    try {
      const h = await bigHolder(new PublicKey(USDC_MINT));
      const t = await buildUserTx(await depositIxs(h.owner, e.address, BigInt(1_000_000)), 300_000);
      out.deposit = { owner: h.owner.toBase58(), ...(await simulate(t.transaction)) };
    } catch (err) { out.deposit = { error: (err as Error).message }; }
    try {
      const h = await bigHolder(r.collateralMint);
      const t = await buildUserTx(await redeemIxs(h.owner, e.address, BigInt(1_000_000)), 300_000);
      out.redeem = { owner: h.owner.toBase58(), ...(await simulate(t.transaction)) };
      // buy-in that needs savings: wallet USDC + 1 USDC
      const pos = await earnPosition(h.owner.toBase58());
      const { usdcBalance } = await import("@/lib/solana");
      const usdc = await usdcBalance(h.owner.toBase58());
      if (pos.value > 2_000_000) {
        const t2 = await buildUserTransfer(h.owner.toBase58(), e.address.toBase58(), usdc + 1_000_000);
        out.pull = { usdc, savings: pos.value, ...(await simulate(t2.transaction)) };
      }
    } catch (err) { out.redeem = { error: (err as Error).message }; }
    return ok(out);
  }
  await tickDueTables();
  await reconcile(true);
  return ok({ ok: true });
});
