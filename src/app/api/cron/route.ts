import { PublicKey, SystemProgram, Transaction, VersionedTransaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { bad, handle, ok } from "@/lib/api";
import { tickDueTables } from "@/lib/game";
import { reconcile } from "@/lib/payments";
import { buildUserTx, buildUserTransfer, connection, escrow } from "@/lib/solana";
import { depositIxs, earnPosition, loadReserve, redeemIxs, reserveBlocked, supplyApy } from "@/lib/earn";
import { USDC_MINT } from "@/lib/config";

/** A wallet (on-curve owner of the ATA) that holds a lot of `mint`, for read-only simulations. */
async function bigHolder(mint: PublicKey) {
  const conn = connection();
  const top = await conn.getTokenLargestAccounts(mint, "confirmed");
  const accs = top.value.slice(0, 20);
  const infos = await conn.getMultipleParsedAccounts(accs.map((t) => t.address), { commitment: "confirmed" });
  for (let i = 0; i < accs.length; i++) {
    const owner = (infos.value[i]?.data as { parsed?: { info?: { owner?: string } } })?.parsed?.info?.owner;
    if (!owner) continue;
    const pk = new PublicKey(owner);
    if (!PublicKey.isOnCurve(pk.toBytes())) continue;
    if (!getAssociatedTokenAddressSync(mint, pk, false).equals(accs[i].address)) continue;
    return { owner: pk, amount: Number(accs[i].amount) };
  }
  throw new Error("no suitable holder found");
}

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
    const part = new URL(req.url).searchParams.get("part");
    const owner = new URL(req.url).searchParams.get("owner");
    if (part === "deposit") try {
      const h = owner ? { owner: new PublicKey(owner) } : await bigHolder(new PublicKey(USDC_MINT));
      const t = await buildUserTx(await depositIxs(h.owner, e.address, BigInt(1_000_000)), 300_000);
      out.deposit = { owner: h.owner.toBase58(), ...(await simulate(t.transaction)) };
    } catch (err) { out.deposit = { error: (err as Error).message }; }
    if (part === "roundtrip") try {
      // deposit 1 USDC and redeem ~99% of the kUSDC it mints, in one simulated transaction
      const h = owner ? new PublicKey(owner) : await recentUsdcHolder(r.address);
      const { usdcToCtokens } = await import("@/lib/earn");
      const minted = usdcToCtokens(r, BigInt(1_000_000)) - BigInt(2);
      const back = (minted * BigInt(99)) / BigInt(100);
      const ixs = [...(await depositIxs(h, e.address, BigInt(1_000_000))), ...(await redeemIxs(h, e.address, back))];
      const t = await buildUserTx(ixs, 400_000);
      out.roundtrip = { owner: h.toBase58(), minted: minted.toString(), redeem: back.toString(), ...(await simulate(t.transaction)) };
    } catch (err) { out.roundtrip = { error: (err as Error).message }; }
    if (part === "redeem") try {
      const h = owner ? { owner: new PublicKey(owner) } : await bigHolder(r.collateralMint);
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
