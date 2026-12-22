"use client";

import { useState } from "react";
import { useApp } from "@/components/Providers";
import { Toast } from "@/components/ui";
import { FreeChipsCard } from "@/components/FreeChips";
import { XP, dailyRewardXp, levelProgress } from "@/lib/progression";
import { IconCircleCheckFilled, IconCrown, IconFlame, IconGift } from "@tabler/icons-react";

export default function Rewards() {
  const { me, authenticated, login, api, refreshMe } = useApp();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);
  const [nowMs] = useState(() => Date.now());
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const yesterday = new Date(nowMs - 86400000).toISOString().slice(0, 10);
  const lastDaily = me?.lastDaily ? String(me.lastDaily).slice(0, 10) : null;
  const claimed = lastDaily === today;
  const streakAlive = lastDaily === today || lastDaily === yesterday;
  const current = streakAlive ? (me?.dailyStreak ?? 0) : 0;
  const nextDay = claimed ? current : current + 1;
  // position inside the current 7-day cycle
  const filled = claimed ? ((current - 1) % 7) + 1 : current % 7;
  const cycleStart = claimed ? current - filled : current - filled; // streak count before day 1 of this cycle

  async function claim() {
    setBusy(true);
    try {
      const r = await api<{ streak: number; xp: number }>("/api/daily", { method: "POST" });
      setToast({ msg: `+${r.xp} XP · ${r.streak}-day streak`, kind: "ok" });
      await refreshMe();
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-[820px] mx-auto space-y-4">
      <h1 className="font-display text-2xl">Rewards</h1>
      <div className="panel p-4 sm:p-5">
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({ length: 7 }).map((_, i) => {
            const day = i + 1;
            const done = day <= filled;
            const isNext = !claimed && day === filled + 1;
            return (
              <div
                key={day}
                className={`rounded-xl border py-2 sm:py-2.5 text-center ${done ? "border-win/50 bg-win/10" : isNext ? "border-gold bg-gold/10" : "border-line bg-panel2"}`}
              >
                <div className="text-[10px] sm:text-[11px] text-muted font-medium uppercase">Day {day}</div>
                <div className={`flex justify-center my-1 ${done ? "text-win" : day === 7 ? "text-gold" : "text-[#9a9eb8]"}`}>
                  {done ? <IconCircleCheckFilled size={22} /> : day === 7 ? <IconCrown size={22} /> : <IconGift size={22} stroke={1.7} />}
                </div>
                <div className="text-xs sm:text-sm font-semibold text-gold">+{dailyRewardXp(cycleStart + day)}</div>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 mt-4">
          <div className="flex-1">
            <div className="font-display text-lg flex items-center gap-1.5">
              <IconFlame size={20} className="text-orange-400" /> {current}-day streak
            </div>
            <div className="text-muted text-sm">{claimed ? "Come back tomorrow." : `Today: +${dailyRewardXp(nextDay)} XP`}</div>
          </div>
          {authenticated ? (
            <button className="btn btn-gold" disabled={busy || claimed || !me?.username} onClick={claim}>
              {claimed ? "Claimed" : busy ? "Claiming…" : "Claim"}
            </button>
          ) : (
            <button className="btn btn-violet" onClick={login}>
              Sign in
            </button>
          )}
        </div>
      </div>
      <FreeChipsCard onResult={(msg, kind) => setToast({ msg, kind })} />
      {me && (
        <div className="panel p-4 sm:p-5">
          {(() => {
            const p = levelProgress(me.xp);
            return (
              <>
                <div className="flex justify-between text-sm mb-2">
                  <span className="font-semibold">Level {p.level}</span>
                  <span className="text-muted">
                    {p.into.toLocaleString()} / {p.needed.toLocaleString()} XP
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/40 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet to-gold" style={{ width: `${p.pct * 100}%` }} />
                </div>
                <div className="text-xs text-muted mt-3">
                  +{XP.handPlayed} XP per hand · +{XP.handWon} XP per pot won · +{XP.perDollarWon} XP per $1 won at USDC tables
                </div>
              </>
            );
          })()}
        </div>
      )}
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}
