"use client";

import { useCallback, useState } from "react";
import { DAILY_CHIPS, fmtChips } from "@/lib/config";
import { useApp } from "./Providers";

/** A little poker chip, used wherever an amount is in free chips instead of USDC. */
export function ChipIcon({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 w-[0.95em] h-[0.95em] rounded-full bg-[#8b5cf6] border-[0.17em] border-dashed border-white/85 shadow-[0_0_0_1px_#4b25a6,inset_0_0_0_0.1em_#6d3ee0] align-[-0.12em] ${className}`}
    />
  );
}

/** "🟣 1,000": an amount of free chips with the chip icon. */
export function Chips({ v, sign = false, className = "" }: { v: number; sign?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <ChipIcon />
      {fmtChips(v, { sign })}
    </span>
  );
}

/** A pair like blinds or a buy-in range, with one chip icon: "🟣 5/10". */
export function ChipsPair({ a, b, sep = "/", className = "" }: { a: number; b: number; sep?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <ChipIcon />
      {fmtChips(a)}
      {sep}
      {fmtChips(b)}
    </span>
  );
}

/** Free-chip balance and the once-a-day claim. */
export function useFreeChips() {
  const { me, api, refreshMe, login } = useApp();
  const [busy, setBusy] = useState(false);
  const claim = useCallback(async () => {
    if (!me) {
      login();
      return null;
    }
    setBusy(true);
    try {
      const r = await api<{ chips: number; claimed: number }>("/api/chips", { method: "POST" });
      await refreshMe();
      return r;
    } finally {
      setBusy(false);
    }
  }, [me, api, refreshMe, login]);
  return { chips: me?.playChips ?? 0, claimable: !!me?.chipsClaimable, signedIn: !!me, claim, busy };
}

/** Card with the daily free-chips claim button. */
export function FreeChipsCard({ onResult, compact = false }: { onResult?: (msg: string, kind: "ok" | "error") => void; compact?: boolean }) {
  const { chips, claimable, signedIn, claim, busy } = useFreeChips();
  const { me } = useApp();
  async function go() {
    try {
      const r = await claim();
      if (r) onResult?.(`+${fmtChips(r.claimed)} free chips! You have ${fmtChips(r.chips)} now.`, "ok");
    } catch (e) {
      onResult?.((e as Error).message, "error");
    }
  }
  return (
    <div className={`panel relative overflow-hidden ${compact ? "p-4" : "p-5"}`}>
      <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(circle at 10% 30%, #8b5cf633, transparent 55%)" }} />
      <div className="relative flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="text-5xl leading-none">
          <ChipIcon />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display text-2xl">Free chips</div>
          <div className="text-sm text-muted">
            Claim {fmtChips(DAILY_CHIPS)} free chips every day and play the free tables. No deposit, nothing to lose.
            {signedIn && (
              <>
                {" "}
                Balance: <Chips v={chips} className="text-white font-semibold" />
              </>
            )}
          </div>
        </div>
        <button className="btn btn-violet text-lg !px-6 shrink-0" disabled={busy || (signedIn && (!claimable || !me?.username))} onClick={go}>
          {!signedIn ? "Sign in to claim" : busy ? "Claiming…" : claimable ? `Claim ${fmtChips(DAILY_CHIPS)}` : "Claimed today ✓"}
        </button>
      </div>
    </div>
  );
}
