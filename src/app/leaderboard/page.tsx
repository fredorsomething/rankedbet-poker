"use client";

import Link from "next/link";
import { useState } from "react";
import { fmtUsd } from "@/lib/config";
import { LevelShield, PlayerName, usePoll } from "@/components/ui";
import { IconTrophy } from "@tabler/icons-react";
import { Avatar, Place } from "@/components/icons";

type Row = {
  username: string;
  avatar: string;
  level: number;
  xp: number;
  netProfit: number;
  biggestPot: number;
  handsWon: number;
  handsPlayed: number;
  badges: string[];
  owner: boolean;
};

const TABS = [
  { k: "xp", l: "Level", val: (r: Row) => `${r.xp.toLocaleString()} XP` },
  { k: "profit", l: "Profit", val: (r: Row) => fmtUsd(r.netProfit, { sign: true }) },
  { k: "pot", l: "Biggest Pot", val: (r: Row) => fmtUsd(r.biggestPot) },
  { k: "wins", l: "Hands Won", val: (r: Row) => r.handsWon.toLocaleString() },
] as const;

export default function Leaderboard() {
  const [tab, setTab] = useState<(typeof TABS)[number]["k"]>("xp");
  const [rows, setRows] = useState<Row[] | null>(null);
  usePoll(
    async () => {
      const r = await fetch(`/api/leaderboard?by=${tab}`, { cache: "no-store" }).then((x) => x.json());
      setRows(r.rows ?? []);
    },
    15000,
    [tab],
  );
  const t = TABS.find((x) => x.k === tab)!;

  return (
    <div className="p-4 sm:p-6 max-w-[900px] mx-auto">
      <h1 className="font-display text-4xl mb-1 flex items-center gap-3">
        <IconTrophy size={36} stroke={1.8} className="text-gold shrink-0" /> Leaderboard
      </h1>
      <p className="text-muted mb-5">The best grinders on RankedBet. Ranks are earned, never bought.</p>
      <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar">
        {TABS.map((x) => (
          <button
            key={x.k}
            onClick={() => {
              setTab(x.k);
              setRows(null);
            }}
            className={`chip-btn !px-4 font-display !text-[15px] ${tab === x.k ? "!bg-gold/15 !border-gold/60 text-white" : ""}`}
          >
            {x.l}
          </button>
        ))}
      </div>
      <div className="panel divide-y divide-line">
        {rows?.map((r, i) => (
          <div key={r.username} className={`flex items-center gap-3 px-4 py-3 ${i < 3 ? "bg-gold/[.04]" : ""}`}>
            <div className="w-8 flex justify-center font-display text-lg text-muted">
              <Place i={i} />
            </div>
            <div className="w-10 h-10 rounded-xl bg-panel2 border border-line flex items-center justify-center">
              <Avatar a={r.avatar} size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <PlayerName username={r.username} level={r.level} owner={r.owner} badges={r.badges} />
              <div className="text-xs text-muted">{r.handsPlayed.toLocaleString()} hands</div>
            </div>
            <LevelShield level={r.level} owner={r.owner} />
            <div className={`font-display text-lg w-32 text-right ${tab === "profit" ? (r.netProfit >= 0 ? "text-win" : "text-red-400") : "text-white"}`}>
              {t.val(r)}
            </div>
          </div>
        ))}
        {rows && rows.length === 0 && (
          <div className="p-8 text-center text-muted">
            Nobody here yet.{" "}
            <Link href="/" className="text-gold">
              Be the first
            </Link>
          </div>
        )}
        {!rows && <div className="p-8 text-center text-muted">Loading…</div>}
      </div>
    </div>
  );
}
