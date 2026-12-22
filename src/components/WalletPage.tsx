"use client";

import { useExportWallet } from "@privy-io/react-auth/solana";
import { useState } from "react";
import { EXPLORER, EXPLORER_ADDR, fmtUsd } from "@/lib/config";
import { useApp } from "./Providers";
import { spendableOf, useDeposit, useSigner, useWallet } from "./hooks";
import EarnCard from "./EarnCard";
import { Usdc } from "./Usdc";
import { Toast, shortAddr } from "./ui";
import { IconCheck, IconCopy, IconExternalLink, IconKey, IconPlus } from "@tabler/icons-react";

const STATUS_COLOR: Record<string, string> = {
  sent: "text-win",
  confirmed: "text-win",
  credited: "text-win",
  refunded: "text-gold",
  pending: "text-gold",
  sending: "text-gold",
  submitting: "text-gold",
  unknown: "text-gold",
  failed: "text-red-400",
};

export default function WalletPage() {
  const { me, authenticated, login, api } = useApp();
  const { info, refresh } = useWallet();
  const total = spendableOf(info);
  const saved = info?.earn?.value ?? 0;
  const { exportWallet } = useExportWallet();
  const sign = useSigner();
  const [dest, setDest] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);
  const deposit = useDeposit(() => setToast({ msg: "Deposit received. It can take a few seconds to show up.", kind: "ok" }));

  if (!authenticated) {
    return (
      <div className="p-10 text-center">
        <div className="font-display text-3xl mb-3">Your wallet</div>
        <p className="text-muted mb-5">Sign in to get your wallet.</p>
        <button className="btn btn-violet text-lg" onClick={login}>
          Sign in
        </button>
      </div>
    );
  }

  const wallet = me?.wallet;
  const atTables = info?.atTables ?? [];
  const chips = atTables.reduce((a, t) => a + t.stack + t.inPot, 0);

  async function withdraw(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const micro = Math.round(Number(amount) * 1e6);
      const prep = await api<{ withdrawalId: string; transaction: string }>("/api/withdraw", {
        method: "POST",
        json: { destination: dest, amount: micro },
      });
      const signed = await sign(prep.transaction, true);
      const r = await api<{ signature: string }>("/api/withdraw", {
        method: "PUT",
        json: { withdrawalId: prep.withdrawalId, signedTransaction: signed },
      });
      setToast({ msg: `Sent! ${r.signature.slice(0, 10)}…`, kind: "ok" });
      setAmount("");
      void refresh();
    } catch (err) {
      setToast({ msg: (err as Error).message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-[900px] mx-auto space-y-4">
      <div className="panel p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[200px]">
            <div className="text-xs text-muted font-medium uppercase tracking-wide">Balance</div>
            <div className="font-display text-4xl mt-1">{info ? <Usdc v={total} className="gap-2 text-win" /> : "…"}</div>
            {(saved > 0 || chips > 0) && info && (
              <div className="text-muted text-sm mt-1">
                {saved > 0 && (
                  <>
                    <span className="text-win">{fmtUsd(saved)}</span> earning
                  </>
                )}
                {saved > 0 && chips > 0 && " · "}
                {chips > 0 && (
                  <>
                    <span className="text-win">{fmtUsd(chips)}</span> at tables
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              className="btn btn-green"
              disabled={!deposit.ready}
              onClick={() => {
                try {
                  deposit.open();
                } catch (e) {
                  setToast({ msg: (e as Error).message, kind: "error" });
                }
              }}
            >
              <IconPlus size={17} stroke={2.6} /> Deposit
            </button>
            <button
              className="btn btn-dark"
              disabled={!wallet}
              onClick={() => wallet && exportWallet({ address: wallet }).catch(() => {})}
              title="Export private key"
            >
              <IconKey size={17} />
              <span className="max-sm:hidden">Export key</span>
            </button>
          </div>
        </div>
        {atTables.length > 0 && (
          <div className="mt-4 pt-3 border-t border-line space-y-1 text-sm">
            {atTables.map((t) => (
              <a key={t.tableId} href={`/table/${t.tableId}`} className="flex justify-between text-[#c3c6da] hover:text-white">
                <span>{t.name}</span>
                <span className="font-medium text-win">{fmtUsd(t.stack + t.inPot)}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      <EarnCard onToast={setToast} />

      <div className="grid md:grid-cols-2 gap-4">
        <div className="panel p-5">
          <div className="font-display text-base mb-2">Your Solana address</div>
          <div className="flex gap-2">
            <div className="flex-1 min-w-0 bg-black/30 border border-line rounded-lg px-3 py-2 font-mono text-[13px] break-all">
              {wallet ?? "Creating your wallet…"}
            </div>
            <button
              type="button"
              className="icon-btn !h-auto !min-w-10"
              disabled={!wallet}
              title="Copy address"
              onClick={() => {
                if (!wallet) return;
                void navigator.clipboard.writeText(wallet);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <IconCheck size={17} /> : <IconCopy size={17} />}
            </button>
          </div>
          <div className="flex items-center justify-between mt-2 text-xs text-muted">
            <span>Send USDC on Solana only</span>
            {wallet && (
              <a className="inline-flex items-center gap-1 hover:text-white" href={EXPLORER_ADDR(wallet)} target="_blank" rel="noreferrer">
                Solscan <IconExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
        <form onSubmit={withdraw} className="panel p-5 space-y-2.5">
          <div className="font-display text-base">Withdraw</div>
          <input className="input font-mono text-sm" placeholder="Solana address" value={dest} onChange={(e) => setDest(e.target.value)} />
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>
              <input className="input !pl-6" placeholder="0.00" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <button type="button" className="chip-btn" onClick={() => info && setAmount((Math.floor(total / 1e4) / 100).toFixed(2))}>
              Max
            </button>
            <button className="btn btn-violet" disabled={busy || !dest || !amount}>
              {busy ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      </div>

      <div className="panel p-5">
        <div className="font-display text-base mb-2">Activity</div>
        <div className="divide-y divide-line text-sm">
          {[
            ...(info?.deposits ?? []).map((d) => ({
              k: `d${d.id}`,
              label: `Buy-in · ${d.table_id}`,
              amount: -d.amount,
              status: d.status,
              sig: d.signature,
              at: d.created_at,
            })),
            ...(info?.payouts ?? []).map((p) => ({
              k: `p${p.id}`,
              label: `Cash-out (${p.reason})`,
              amount: p.amount,
              status: p.status,
              sig: p.signature,
              at: p.created_at,
            })),
            ...(info?.withdrawals ?? []).map((w) => ({
              k: `w${w.id}`,
              label: `Withdraw to ${shortAddr(w.destination)}`,
              amount: -w.amount,
              status: w.status,
              sig: w.signature,
              at: w.created_at,
            })),
            ...(info?.earnTxs ?? []).map((t) => ({
              k: `e${t.id}`,
              label: t.kind === "deposit" ? "Moved into savings" : "Moved out of savings",
              amount: 0,
              shown: t.amount,
              status: t.status,
              sig: t.signature,
              at: t.created_at,
            })),
          ]
            .sort((a, b) => +new Date(b.at) - +new Date(a.at))
            .map((r) => (
              <div key={r.k} className="flex items-center gap-3 py-2.5">
                <div className="flex-1">
                  <div className="text-white">{r.label}</div>
                  <div className="text-xs text-muted">{new Date(r.at).toLocaleString()}</div>
                </div>
                <div className={`text-xs font-bold uppercase ${STATUS_COLOR[r.status] ?? "text-muted"}`}>{r.status}</div>
                {r.sig ? (
                  <a href={EXPLORER(r.sig)} target="_blank" rel="noreferrer" className="text-xs text-muted hover:text-gold w-16 text-right">
                    tx <IconExternalLink size={12} className="inline align-[-2px]" />
                  </a>
                ) : (
                  <span className="w-16" />
                )}
                {"shown" in r ? (
                  <div className="font-display w-24 text-right text-muted">{fmtUsd(r.shown as number)}</div>
                ) : (
                  <div className={`font-display w-24 text-right ${r.amount >= 0 ? "text-win" : "text-white"}`}>{fmtUsd(r.amount, { sign: true })}</div>
                )}
              </div>
            ))}
          {info && !info.deposits.length && !info.payouts.length && !info.withdrawals.length && !info.earnTxs?.length && (
            <div className="text-muted py-4">No activity yet.</div>
          )}
        </div>
      </div>
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}
