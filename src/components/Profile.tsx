"use client";

import { type ReactNode, useEffect, useState } from "react";
import { EXPLORER_ADDR, fmtUsd } from "@/lib/config";
import { AVATARS, BADGES, RANKS, levelProgress, rankFor } from "@/lib/progression";
import { useApp } from "./Providers";
import PlayerHistory from "./PlayerHistory";
import { TipModal, useSocial } from "./Social";
import { LevelShield, RankTag, Toast, shortAddr } from "./ui";
import { IconCoin, IconExternalLink, IconFlame, IconStarFilled } from "@tabler/icons-react";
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
  tipsReceived: number;
  tipsSent: number;
};

export default function Profile({ username }: { username: string }) {
  const { me, api, setMe, login } = useApp();
  const { rep } = useSocial();
  const [u, setU] = useState<U | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const [repBusy, setRepBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState(false);

  useEffect(() => {
    fetch(`/api/users/${encodeURIComponent(username)}`).then(async (r) => {
      const j = await r.json();
      if (!r.ok) setErr(j.error);
      else setU(j.user);
    });
  }, [username, me?.avatar]);

  if (err) return <div className="p-10 text-center text-muted">{err}</div>;
  if (!u) return <div className="p-10 text-center text-muted">Loading…</div>;

  const p = levelProgress(u.xp);
  const rank = rankFor(p.level, u.owner);
  const isMe = me?.username === u.username;
  const winRate = u.handsPlayed ? ((u.handsWon / u.handsPlayed) * 100).toFixed(1) : "0.0";

  async function giveRep() {
    if (!me) return login();
    setRepBusy(true);
    try {
      const r = await rep(u!.username);
      setU((x) => (x ? { ...x, rep: r.rep } : x));
      setToast({ msg: `+1 rep to ${r.to}`, kind: "ok" });
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
    } finally {
      setRepBusy(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-[1000px] mx-auto space-y-5">
      <div className="panel p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(circle at 15% 20%, ${rank.color}22, transparent 55%)` }} />
        <div className="relative flex flex-col sm:flex-row gap-5 sm:items-center">
          <button
            disabled={!isMe}
            onClick={() => setPick((v) => !v)}
            className="w-24 h-24 rounded-3xl bg-panel2 border-2 flex items-center justify-center text-5xl shrink-0"
            style={{ borderColor: rank.color, boxShadow: `0 0 30px ${rank.glow}` }}
            title={isMe ? "Change avatar" : undefined}
          >
            <Avatar a={u.avatar} size={54} />
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <RankTag level={p.level} owner={u.owner} size="md" />
              <h1 className="font-display text-4xl" style={{ color: p.level >= 10 || u.owner ? rank.color : "#fff" }}>
                {u.username}
              </h1>
              <LevelShield level={p.level} owner={u.owner} />
            </div>
            <div className="text-muted text-sm mt-1">
              #{u.xpRank} by XP · joined {new Date(u.joined).toLocaleDateString()}
              {u.wallet && (
                <>
                  {" "}
                  ·{" "}
                  <a className="hover:text-gold" href={EXPLORER_ADDR(u.wallet)} target="_blank" rel="noreferrer">
                    {shortAddr(u.wallet)} <IconExternalLink size={13} className="inline align-[-2px]" />
                  </a>
                </>
              )}
            </div>
            <div className="mt-3 max-w-md">
              <div className="flex justify-between text-xs text-muted mb-1">
                <span>Level {p.level}</span>
                <span>
                  {p.into.toLocaleString()} / {p.needed.toLocaleString()} XP
                </span>
              </div>
              <div className="h-3 rounded-full bg-black/40 border border-line overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${p.pct * 100}%`, background: `linear-gradient(90deg, ${rank.color}99, ${rank.color})` }}
                />
              </div>
            </div>
          </div>
          {!isMe && (
            <div className="flex sm:flex-col gap-2 shrink-0">
              <button className="btn btn-gold px-4 py-2 text-sm" onClick={() => (me ? setTipOpen(true) : login())}>
                <IconCoin size={17} /> Tip
              </button>
              <button className="btn btn-violet px-4 py-2 text-sm disabled:opacity-50" disabled={repBusy} onClick={giveRep}>
                <IconStarFilled size={15} /> +Rep
              </button>
            </div>
          )}
        </div>
        {pick && isMe && (
          <div className="relative grid grid-cols-8 gap-2 mt-4">
            {AVATARS.map((a) => (
              <button
                key={a}
                className={`h-11 rounded-xl border grid place-items-center ${a === u.avatar ? "border-gold bg-gold/15" : "border-line bg-panel2"}`}
                onClick={async () => {
                  const r = await api<{ me: NonNullable<typeof me> }>("/api/me", { method: "PATCH", json: { avatar: a } });
                  setMe(r.me);
                  setPick(false);
                }}
              >
                <Avatar a={a} size={24} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Hands played" value={u.handsPlayed.toLocaleString()} />
        <Stat label="Win rate" value={`${winRate}%`} />
        <Stat label="Net profit" value={fmtUsd(u.netProfit, { sign: true })} color={u.netProfit >= 0 ? "text-win" : "text-red-400"} />
        <Stat label="Biggest pot" value={fmtUsd(u.biggestPot)} color="text-gold" />
        <Stat label="Hands won" value={u.handsWon.toLocaleString()} />
        <Stat label="Total wagered" value={fmtUsd(u.totalWagered)} />
        <Stat label="Daily streak" value={u.dailyStreak.toLocaleString()} icon={<IconFlame size={22} className="text-orange-400" />} />
        <Stat label="Total XP" value={u.xp.toLocaleString()} />
        <Stat label="Rep" value={u.rep.toLocaleString()} color="text-[#c4b5fd]" icon={<IconStarFilled size={20} />} />
        <Stat label="Tips received" value={fmtUsd(u.tipsReceived)} color="text-gold" />
        <Stat label="Tips sent" value={fmtUsd(u.tipsSent)} />
        <Stat label="Avg bet / hand" value={fmtUsd(u.handsPlayed ? u.totalWagered / u.handsPlayed : 0)} />
      </div>

      <PlayerHistory username={u.username} />

      <div className="panel p-5">
        <div className="font-display text-xl mb-3">Badges</div>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
          {Object.values(BADGES).map((b) => {
            const has = u.badges.includes(b.key);
            return (
              <div
                key={b.key}
                className={`flex items-center gap-3 rounded-xl border p-3 ${has ? "bg-panel2" : "border-line opacity-35 grayscale"}`}
                style={has ? { borderColor: `${b.color}66` } : {}}
              >
                <BadgeIcon icon={b.icon} color={b.color} size={28} />
                <div>
                  <div className="font-display" style={{ color: has ? b.color : undefined }}>
                    {b.name}
                  </div>
                  <div className="text-xs text-muted">{b.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel p-5">
        <div className="font-display text-xl mb-3">Rank ladder</div>
        <div className="flex flex-wrap gap-2">
          {RANKS.map((r) => (
            <div
              key={r.key}
              className={`rounded-xl px-3 py-2 border ${p.level >= r.min ? "" : "opacity-40"}`}
              style={{ borderColor: `${r.color}55`, background: `${r.color}12` }}
            >
              <span className="rank-tag" style={{ color: r.color }}>
                [{r.tag}]
              </span>
              <span className="text-xs text-muted ml-2">Lv {r.min}+</span>
            </div>
          ))}
        </div>
      </div>
      <TipModal
        to={tipOpen ? u.username : null}
        onClose={() => setTipOpen(false)}
        onDone={(msg, kind) => {
          setToast({ msg, kind });
          if (kind === "ok")
            fetch(`/api/users/${encodeURIComponent(u.username)}`)
              .then((r) => r.json())
              .then((j) => j.user && setU(j.user));
        }}
      />
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

function Stat({ label, value, color = "text-white", icon }: { label: string; value: string; color?: string; icon?: ReactNode }) {
  return (
    <div className="panel px-4 py-3">
      <div className={`font-display text-2xl flex items-center gap-1.5 ${color}`}>
        {icon}
        {value}
      </div>
      <div className="text-xs text-muted font-semibold uppercase">{label}</div>
    </div>
  );
}
