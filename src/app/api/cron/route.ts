import { SystemProgram, Transaction } from "@solana/web3.js";
import { bad, handle, ok } from "@/lib/api";
import { tickDueTables } from "@/lib/game";
import { reconcile } from "@/lib/payments";
import { connection, escrow } from "@/lib/solana";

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
  await tickDueTables();
  await reconcile(true);
  return ok({ ok: true });
});
