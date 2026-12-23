"use client";

import { useCallback, useState } from "react";
import { DAILY_CHIPS, fmtChips } from "@/lib/config";
import { useApp } from "./Providers";

/** A poker chip, used wherever an amount is in free chips instead of USDC. Sized by font size. */
export function ChipIcon({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 w-[0.95em] h-[0.95em] rounded-full bg-[#8b5cf6] border-[0.17em] border-dashed border-white/85 shadow-[0_0_0_1px_#4b25a6,inset_0_0_0_0.1em_#6d3ee0] align-[-0.12em] ${className}`}
    />
  );
}

/** "1,000" with the chip icon: an amount of free chips with the chip icon. */
export function Chips({ v, sign = false, className = "" }: { v: number; sign?: boolean; className?: string }) {
  return (
    <span translate="no" className={`notranslate inline-flex items-center gap-1 align-middle ${className}`}>
      <ChipIcon />
      {fmtChips(v, { sign })}
    </span>
  );
}

/** A pair like blinds or a buy-in range, with one chip icon, e.g. "5/10". */
export function ChipsPair({ a, b, sep = "/", className = "" }: { a: number; b: number; sep?: string; className?: string }) {
  return (
    <span translate="no" className={`notranslate inline-flex items-center gap-1 align-middle ${className}`}>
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
export function FreeChipsCard({ onResult }: { onResult?: (msg: string, kind: "ok" | "error") => void }) {
  const { chips, claimable, signedIn, claim, busy } = useFreeChips();
  const { me } = useApp();
  async function go() {
    try {
      const r = await claim();
      if (r) onResult?.(`+${fmtChips(r.claimed)} free chips`, "ok");
    } catch (e) {
      onResult?.((e as Error).message, "error");
    }
  }
  return (
    <div className="panel flex items-center gap-3 sm:gap-4 px-4 py-3.5 sm:px-5">
      <ChipIcon className="text-3xl" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold">Free chips</div>
        <div className="text-sm text-muted">
          {fmtChips(DAILY_CHIPS)} a day for the free tables, blackjack and cases
          {signedIn && (
            <>
              {" "}
              · <Chips v={chips} className="text-white font-medium" />
            </>
          )}
        </div>
      </div>
      <button className="btn btn-violet shrink-0" disabled={busy || (signedIn && (!claimable || !me?.username))} onClick={go}>
        {!signedIn ? "Sign in" : busy ? "Claiming…" : claimable ? `Claim ${fmtChips(DAILY_CHIPS)}` : "Claimed"}
      </button>
    </div>
  );
}

/** Daily free-chip claim, shown above the free tables and games. `chips` overrides the balance shown, e.g. mid-round. */
export function FreeClaim({ onResult, chips: shown }: { onResult: (msg: string, kind: "ok" | "error") => void; chips?: number }) {
  const { chips, claimable, signedIn, claim, busy } = useFreeChips();
  return (
    <div className="flex items-center gap-2.5 mb-2.5 px-1 text-sm text-muted">
      <span>Play money, no cash value.</span>
      <div className="ml-auto flex items-center gap-2.5">
        {signedIn && <Chips v={shown ?? chips} className="text-white font-medium" />}
        {(!signedIn || claimable) && (
          <button
            className="btn btn-violet !py-1 !px-3 text-sm"
            disabled={busy}
            onClick={async () => {
              try {
                const r = await claim();
                if (r) onResult(`+${fmtChips(r.claimed)} free chips`, "ok");
              } catch (e) {
                onResult((e as Error).message, "error");
              }
            }}
          >
            {busy ? "Claiming…" : `Claim ${fmtChips(DAILY_CHIPS)}`}
          </button>
        )}
      </div>
    </div>
  );
}
