"use client";

import { useCallback, useEffect, useState } from "react";
import { IconCoin, IconExternalLink, IconMinus, IconPlus } from "@tabler/icons-react";
import { EXPLORER_ADDR, fmtUsd } from "@/lib/config";
import { AVATARS, BADGES, levelProgress, rankFor } from "@/lib/progression";
import { useApp } from "./Providers";
import PlayerHistory from "./PlayerHistory";
import { TipModal, useSocial } from "./Social";
import { LevelShield, RankTag, Toast, shortAddr, Watermark } from "./ui";
import { Avatar, BadgeIcon } from "./icons";

type U = {
  username: string;
  avatar: string;
  xp: number;
  badges: string[];
  handsPlayed: number;
  handsWon: number;
  netProfit: number;
  biggestPot: number;
  totalWagered: number;
  dailyStreak: number;
  joined: string;
  wallet: string | null;
  owner: boolean;
  xpRank: number;
  rep: number;
  repUp: number;
  repDown: number;
  myVote: number;
  tipsReceived: number;
  tipsSent: number;
};

export default function Profile({ username }: { username: string }) {
  const { me, api, setMe, login, authenticated } = useApp();
  const { rep } = useSocial();
  const [u, setU] = useState<U | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const [repBusy, setRepBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState(false);

  const load = useCallback(
    () =>
      api<{ user: U }>(`/api/users/${encodeURIComponent(username)}`)
        .then((j) => setU(j.user))
        .catch((e) => setErr((e as Error).message || "Player not found")),
    [api, username],
  );
  useEffect(() => {
    void load();
  }, [load, me?.avatar, authenticated]);

  if (err) return <div className="p-10 text-center text-muted">{err}</div>;
  if (!u) return <div className="p-10 text-center text-muted">Loading…</div>;

  const p = levelProgress(u.xp);
  const rank = rankFor(p.level, u.owner);
  const isMe = me?.username === u.username;
  const winRate = u.handsPlayed ? ((u.handsWon / u.handsPlayed) * 100).toFixed(1) : "0.0";

  async function vote(v: 1 | -1) {
    if (!me) return login();
    const next = u!.myVote === v ? 0 : v;
    setRepBusy(true);
    try {
      const r = await rep(u!.username, next);
      setU((x) =>
        x
          ? {
              ...x,
              rep: r.rep,
              myVote: next,
              repUp: x.repUp - (x.myVote > 0 ? 1 : 0) + (next > 0 ? 1 : 0),
              repDown: x.repDown - (x.myVote < 0 ? 1 : 0) + (next < 0 ? 1 : 0),
            }
          : x,
      );
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
    } finally {
      setRepBusy(false);
    }
  }

  const stats: [string, string, string?][] = [
    ["Hands", u.handsPlayed.toLocaleString()],
    ["Win rate", `${winRate}%`],
    ["Net profit", fmtUsd(u.netProfit, { sign: true }), u.netProfit >= 0 ? "text-win" : "text-red-400"],
    ["Biggest pot", fmtUsd(u.biggestPot), "text-win"],
    ["Wagered", fmtUsd(u.totalWagered), "text-win"],
    ["Streak", `${u.dailyStreak}d`],
    ["Tips in", fmtUsd(u.tipsReceived), "text-win"],
    ["Tips out", fmtUsd(u.tipsSent), "text-win"],
  ];
  const earned = Object.values(BADGES).filter((b) => u.badges.includes(b.key));

  return (
    <div className="p-4 sm:p-6 max-w-[1000px] mx-auto space-y-4">
      <div className="panel p-4 sm:p-5 relative overflow-hidden">
        <Watermark className="right-4 bottom-3 text-[13px] text-white/25" />
        <div className="flex flex-wrap items-center gap-4">
          <button
            disabled={!isMe}
            onClick={() => setPick((v) => !v)}
            className="w-16 h-16 rounded-2xl bg-panel2 border-2 grid place-items-center shrink-0"
            style={{ borderColor: rank.color }}
            title={isMe ? "Change avatar" : undefined}
          >
            <Avatar a={u.avatar} size={36} />
          </button>
          <div className="flex-1 min-w-[200px]">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl" style={{ color: p.level >= 10 || u.owner ? rank.color : "#fff" }}>
                {u.username}
              </h1>
              <RankTag level={p.level} owner={u.owner} size="sm" />
              <LevelShield level={p.level} owner={u.owner} />
              {earned.map((b) => (
                <span key={b.key} title={`${b.name}: ${b.desc}`} className="inline-flex">
                  <BadgeIcon icon={b.icon} color={b.color} size={17} />
                </span>
              ))}
            </div>
            <div className="text-muted text-[13px] mt-1 flex flex-wrap gap-x-2">
              <span>#{u.xpRank} by XP</span>
              <span>·</span>
              <span>Joined {new Date(u.joined).toLocaleDateString()}</span>
              {u.wallet && (
                <>
                  <span>·</span>
                  <a className="hover:text-gold inline-flex items-center gap-1" href={EXPLORER_ADDR(u.wallet)} target="_blank" rel="noreferrer">
                    {shortAddr(u.wallet)} <IconExternalLink size={13} />
                  </a>
                </>
              )}
            </div>
            <div className="mt-2.5 flex items-center gap-2.5 max-w-sm">
              <div className="flex-1 h-1.5 rounded-full bg-black/40 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${p.pct * 100}%`, background: rank.color }} />
              </div>
              <span className="text-[11px] text-muted whitespace-nowrap">
                {p.into.toLocaleString()} / {p.needed.toLocaleString()} XP
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <RepControl u={u} canVote={!isMe} busy={repBusy} onVote={vote} />
            {!isMe && (
              <button className="btn btn-gold !py-2 !px-3.5 text-sm" onClick={() => (me ? setTipOpen(true) : login())}>
                <IconCoin size={17} /> Tip
              </button>
            )}
          </div>
        </div>
        {pick && isMe && (
          <div className="grid grid-cols-8 gap-2 mt-4">
            {AVATARS.map((a) => (
              <button
                key={a}
                className={`h-10 rounded-xl border grid place-items-center ${a === u.avatar ? "border-gold bg-gold/15" : "border-line bg-panel2"}`}
                onClick={async () => {
                  const r = await api<{ me: NonNullable<typeof me> }>("/api/me", { method: "PATCH", json: { avatar: a } });
                  setMe(r.me);
                  setPick(false);
                }}
              >
                <Avatar a={a} size={22} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="panel grid grid-cols-2 sm:grid-cols-4 divide-line [&>div]:border-line">
        {stats.map(([label, value, color], i) => (
          <div
            key={label}
            className={`px-4 py-3 ${i % 4 ? "sm:border-l" : ""} ${i % 2 ? "max-sm:border-l" : ""} ${i >= 2 ? "max-sm:border-t" : ""} ${i >= 4 ? "sm:border-t" : ""}`}
          >
            <div className={`font-display text-lg ${color ?? "text-white"}`}>{value}</div>
            <div className="text-[11px] text-muted uppercase tracking-wide">{label}</div>
          </div>
        ))}
      </div>

      <PlayerHistory username={u.username} />

      <TipModal
        to={tipOpen ? u.username : null}
        onClose={() => setTipOpen(false)}
        onDone={(msg, kind) => {
          setToast({ msg, kind });
          if (kind === "ok") void load();
        }}
      />
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

/** Rep: the net count between a red minus and a green plus. Your rating stays highlighted; click it again to take it back. */
function RepControl({ u, canVote, busy, onVote }: { u: U; canVote: boolean; busy: boolean; onVote: (v: 1 | -1) => void }) {
  const btn = "grid place-items-center w-8 h-8 rounded-lg border transition-colors disabled:opacity-40";
  return (
    <div className="flex items-center gap-1 rounded-xl bg-panel2 border border-line p-1" title={`${u.repUp} up · ${u.repDown} down`}>
      {canVote && (
        <button
          className={`${btn} ${u.myVote < 0 ? "bg-red-500 border-red-500 text-white" : "border-transparent text-red-400 hover:bg-red-500/15"}`}
          disabled={busy}
          onClick={() => onVote(-1)}
          aria-label="Rate down"
          aria-pressed={u.myVote < 0}
        >
          <IconMinus size={16} stroke={3} />
        </button>
      )}
      <div className="px-2 text-center min-w-[44px]">
        <div className={`font-display text-lg leading-none ${u.rep > 0 ? "text-win" : u.rep < 0 ? "text-red-400" : "text-white"}`}>
          {u.rep > 0 ? `+${u.rep}` : u.rep}
        </div>
        <div className="text-[10px] text-muted uppercase tracking-wide mt-0.5">Rep</div>
      </div>
      {canVote && (
        <button
          className={`${btn} ${u.myVote > 0 ? "bg-win border-win text-white" : "border-transparent text-win hover:bg-win/15"}`}
          disabled={busy}
          onClick={() => onVote(1)}
          aria-label="Rate up"
          aria-pressed={u.myVote > 0}
        >
          <IconPlus size={16} stroke={3} />
        </button>
      )}
    </div>
  );
}
