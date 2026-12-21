"use client";

import { useState } from "react";
import { useApp } from "@/components/Providers";
import { Toast } from "@/components/ui";
import { FreeChipsCard } from "@/components/FreeChips";
import { XP, dailyRewardXp, levelProgress } from "@/lib/progression";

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
  const current = streakAlive ? me?.dailyStreak ?? 0 : 0;
  const nextDay = claimed ? current : current + 1;
  // position inside the current 7-day cycle
  const filled = claimed ? ((current - 1) % 7) + 1 : current % 7;
  const cycleStart = claimed ? current - filled : current - filled; // streak count before day 1 of this cycle

  async function claim() {
    setBusy(true);
    try {
      const r = await api<{ streak: number; xp: number }>("/api/daily", { method: "POST" });
      setToast({ msg: `+${r.xp} XP · ${r.streak}-day streak 🔥`, kind: "ok" });
      await refreshMe();
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-[900px] mx-auto space-y-5">
      <div>
        <h1 className="font-display text-4xl">🎁 Daily Rewards</h1>
        <p className="text-muted">Log in every day to stack XP, climb ranks and unlock the 🔥 Dedicated badge. Miss a day and your streak resets.</p>
      </div>
      <div className="panel p-6">
        <div className="grid grid-cols-7 gap-2 sm:gap-3">
          {Array.from({ length: 7 }).map((_, i) => {
            const day = i + 1;
            const done = day <= filled;
            const isNext = !claimed && day === filled + 1;
            return (
              <div
                key={day}
                className={`rounded-2xl border-2 p-2 sm:p-3 text-center ${done ? "border-win/60 bg-win/10" : isNext ? "border-gold bg-gold/10 turn-ring" : "border-line bg-panel2"}`}
              >
                <div className="text-xs text-muted font-semibold">DAY {day}</div>
                <div className="text-2xl sm:text-3xl my-1">{day === 7 ? "👑" : done ? "✅" : "🎁"}</div>
                <div className="font-display text-sm sm:text-base text-gold">+{dailyRewardXp(cycleStart + day)}</div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-4 mt-6">
          <div className="flex-1">
            <div className="font-display text-2xl">🔥 {current}-day streak</div>
            <div className="text-muted text-sm">{claimed ? "Come back tomorrow to keep it going." : `Today's reward: +${dailyRewardXp(nextDay)} XP`}</div>
          </div>
          {authenticated ? (
            <button className="btn btn-gold text-xl !px-8" disabled={busy || claimed || !me?.username} onClick={claim}>
              {claimed ? "Claimed ✓" : busy ? "Claiming…" : "Claim reward"}
            </button>
          ) : (
            <button className="btn btn-violet text-lg" onClick={login}>
              Sign in to claim
            </button>
          )}
        </div>
      </div>
      <FreeChipsCard onResult={(msg, kind) => setToast({ msg, kind })} />
      {me && (
        <div className="panel p-5">
          <div className="font-display text-xl mb-2">Your progress</div>
          {(() => {
            const p = levelProgress(me.xp);
            return (
              <>
                <div className="flex justify-between text-sm text-muted mb-1">
                  <span>Level {p.level}</span>
                  <span>
                    {p.into} / {p.needed} XP to level {p.level + 1}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-black/40 border border-line overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-violet to-gold" style={{ width: `${p.pct * 100}%` }} />
                </div>
              </>
            );
          })()}
        </div>
      )}
      <div className="panel p-5">
        <div className="font-display text-xl mb-2">How to earn XP</div>
        <ul className="text-sm text-[#c4c7dc] space-y-1.5">
          <li>🃏 <b>+{XP.handPlayed} XP</b> for every hand you&apos;re dealt</li>
          <li>🏆 <b>+{XP.handWon} XP</b> for every pot you win, plus <b>+{XP.perDollarWon} XP per $1</b> won (up to +{XP.maxPotBonus})</li>
          <li>🎁 <b>+50 to +250 XP</b> from daily rewards, growing with your streak</li>
          <li>🟣 Free tables earn the hand XP above, without the per-$1 bonus</li>
        </ul>
      </div>
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}
