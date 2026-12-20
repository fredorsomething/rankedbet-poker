"use client";

import { useCallback, useState } from "react";
import { fmtUsd } from "@/lib/config";
import { useApp } from "./Providers";
import { spendableOf, useSigner, useWallet } from "./hooks";
import { Modal } from "./ui";

/** Tip and rep actions. Tips are signed with Privy's confirmation window so the player sees the amount. */
export function useSocial() {
  const { api } = useApp();
  const sign = useSigner();
  const { refresh } = useWallet();
  const tip = useCallback(
    async (to: string, amount: number) => {
      const prep = await api<{ tipId: string; transaction: string; to: string; amount: number }>("/api/tips", {
        method: "POST",
        json: { to, amount },
      });
      const signed = await sign(prep.transaction, true);
      const r = await api<{ signature: string; pending: boolean }>("/api/tips", {
        method: "PUT",
        json: { tipId: prep.tipId, signedTransaction: signed },
      });
      void refresh();
      return { ...r, to: prep.to, amount: prep.amount };
    },
    [api, sign, refresh],
  );
  const rep = useCallback((to: string) => api<{ to: string; rep: number }>("/api/rep", { method: "POST", json: { to } }), [api]);
  return { tip, rep };
}

const PRESETS = [1, 5, 10, 25];

export function TipModal({
  to,
  initialAmount,
  onClose,
  onDone,
}: {
  to: string | null;
  initialAmount?: string;
  onClose: () => void;
  onDone: (msg: string, kind: "ok" | "error") => void;
}) {
  const { info } = useWallet();
  const { tip } = useSocial();
  const [amount, setAmount] = useState(initialAmount ?? "5");
  const [busy, setBusy] = useState(false);
  const bal = spendableOf(info);
  const micro = Math.round(Number(amount) * 1e6);
  const valid = Number.isFinite(micro) && micro >= 100_000;

  async function send() {
    if (!to || !valid) return;
    setBusy(true);
    try {
      const r = await tip(to, micro);
      onDone(r.pending ? `Tip to ${r.to} is confirming…` : `Tipped ${r.to} ${fmtUsd(r.amount)} 💸`, "ok");
      onClose();
    } catch (e) {
      onDone((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!to} onClose={busy ? undefined : onClose} title={`💸 Tip ${to ?? ""}`}>
      <p className="text-muted text-sm mb-4">
        USDC goes straight from your wallet to theirs, and we pay the network fee. Everyone in chat sees the tip.
      </p>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            className={`chip-btn !py-2.5 ${Number(amount) === p ? "!border-gold !text-white" : ""}`}
            onClick={() => setAmount(String(p))}
          >
            ${p}
          </button>
        ))}
      </div>
      <div className="relative mb-2">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>
        <input className="input !pl-6" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
      </div>
      <div className="text-xs text-muted mb-4">
        You have <b className="text-white">{info ? fmtUsd(bal) : "…"}</b>. Minimum $0.10.
      </div>
      <button className="btn btn-gold w-full text-lg" disabled={busy || !valid || (info ? micro > bal : false)} onClick={send}>
        {busy ? "Sending…" : valid ? `Send ${fmtUsd(micro)} tip` : "Enter an amount"}
      </button>
    </Modal>
  );
}
