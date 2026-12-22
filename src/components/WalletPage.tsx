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
        <p className="text-muted mb-5">Sign in to get a Solana wallet in seconds. Nobody else holds your keys, including us.</p>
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
    <div className="p-4 sm:p-6 max-w-[1100px] mx-auto space-y-5">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="panel p-5 md:col-span-2 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-[#2775ca]/20 to-transparent pointer-events-none" />
          <div className="relative">
            <div className="text-muted text-sm font-semibold">WALLET BALANCE</div>
            <div className="font-display text-5xl mt-1">{info ? <Usdc v={total} className="gap-2.5" /> : "…"}</div>
            <div className="text-muted text-sm mt-1">
              USDC on Solana · held in your own embedded wallet
              {saved > 0 && info && (
                <>
                  {" "}
                  · <span className="text-white">{fmtUsd(info.usdc)}</span> idle + <span className="text-win">{fmtUsd(saved)}</span> earning
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2 mt-5">
              <button
                className="btn btn-green text-lg"
                disabled={!deposit.ready}
                onClick={() => {
                  try {
                    deposit.open();
                  } catch (e) {
                    setToast({ msg: (e as Error).message, kind: "error" });
                  }
                }}
              >
                <IconPlus size={18} stroke={2.6} /> Deposit
              </button>
              <button
                className="btn btn-dark"
                disabled={!wallet}
                onClick={() => {
                  if (!wallet) return;
                  void navigator.clipboard.writeText(wallet);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? <IconCheck size={18} /> : <IconCopy size={18} />}
                {copied ? "Copied" : "Copy deposit address"}
              </button>
              <button className="btn btn-ghost" disabled={!wallet} onClick={() => wallet && exportWallet({ address: wallet }).catch(() => {})}>
                <IconKey size={18} /> Export private key
              </button>
            </div>
          </div>
        </div>
        <div className="panel p-5">
          <div className="text-muted text-sm font-semibold">CHIPS AT TABLES</div>
          <div className="font-display text-4xl mt-1 text-gold">{fmtUsd(chips)}</div>
          <div className="mt-3 space-y-1.5 text-sm">
            {atTables.length === 0 && <div className="text-muted">Not seated anywhere.</div>}
            {atTables.map((t) => (
              <a key={t.tableId} href={`/table/${t.tableId}`} className="flex justify-between hover:text-gold">
                <span>{t.name}</span>
                <span className="font-semibold">{fmtUsd(t.stack + t.inPot)}</span>
              </a>
            ))}
          </div>
          <div className="text-xs text-muted mt-3">Chips go back to your wallet the moment you leave a table.</div>
        </div>
      </div>

      <EarnCard onToast={setToast} />

      <div className="grid md:grid-cols-2 gap-4">
        <div className="panel p-5">
          <div className="font-display text-xl mb-1">Deposit</div>
          <p className="text-muted text-sm mb-3">
            Hit <b className="text-white">Deposit</b> to pay with a card, Apple Pay, an exchange, or almost any token on any chain: it arrives as{" "}
            <b className="text-white">USDC on Solana</b> in your own wallet. Already have Solana USDC? Send it straight to your address below. You never need
            SOL: we cover the network fees.
          </p>
          <div className="bg-black/30 border border-line rounded-xl p-3 font-mono text-sm break-all">{wallet ?? "Creating your wallet…"}</div>
          {wallet && (
            <a className="text-xs text-gold hover:underline mt-2 inline-block" href={EXPLORER_ADDR(wallet)} target="_blank" rel="noreferrer">
              View on Solscan <IconExternalLink size={13} className="inline align-[-2px]" />
            </a>
          )}
        </div>
        <form onSubmit={withdraw} className="panel p-5 space-y-3">
          <div className="font-display text-xl">Withdraw</div>
          <p className="text-muted text-sm">Send USDC anywhere, e.g. your exchange deposit address (Solana network) to cash out to fiat. No fee.</p>
          <input className="input font-mono text-sm" placeholder="Destination Solana address" value={dest} onChange={(e) => setDest(e.target.value)} />
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>
              <input className="input !pl-6" placeholder="0.00" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <button type="button" className="chip-btn" onClick={() => info && setAmount((Math.floor(total / 1e4) / 100).toFixed(2))}>
              MAX
            </button>
          </div>
          <button className="btn btn-violet w-full" disabled={busy || !dest || !amount}>
            {busy ? "Sending…" : "Withdraw USDC"}
          </button>
        </form>
      </div>

      <div className="panel p-5">
        <div className="font-display text-xl mb-3">Activity</div>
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
