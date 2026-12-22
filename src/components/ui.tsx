"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { BADGES, rankFor } from "@/lib/progression";
import { BadgeIcon, SuitIcon } from "./icons";

export function RankTag({ level, owner = false, size = "sm" }: { level: number; owner?: boolean; size?: "xs" | "sm" | "md" }) {
  const r = rankFor(level, owner);
  const cls = size === "xs" ? "text-[10px] px-1.5 py-[1px]" : size === "md" ? "text-sm px-2.5 py-0.5" : "text-[11px] px-1.5 py-[2px]";
  return (
    <span
      className={`rank-tag inline-flex items-center rounded-md ${cls}`}
      style={{ color: r.color, background: `${r.color}1a`, border: `1px solid ${r.color}55`, textShadow: `0 0 8px ${r.glow}` }}
      title={`${r.tag} rank`}
    >
      [{r.tag}]
    </span>
  );
}

export function LevelShield({ level, owner = false }: { level: number; owner?: boolean }) {
  const r = rankFor(level, owner);
  return (
    <span
      className="font-display inline-flex items-center justify-center rounded-lg text-[13px] min-w-[34px] h-[26px] px-1.5"
      style={{ background: `linear-gradient(180deg, ${r.color}33, ${r.color}14)`, border: `1px solid ${r.color}66`, color: r.color }}
      title={`Level ${level}`}
    >
      {level}
    </span>
  );
}

export function Badges({ badges, max = 3 }: { badges: string[]; max?: number }) {
  const list = badges.filter((b) => BADGES[b]).slice(0, max);
  if (!list.length) return null;
  return (
    <span className="inline-flex gap-0.5">
      {list.map((b) => (
        <span key={b} title={`${BADGES[b].name}: ${BADGES[b].desc}`} className="inline-flex leading-none">
          <BadgeIcon icon={BADGES[b].icon} color={BADGES[b].color} size={14} />
        </span>
      ))}
    </span>
  );
}

export function PlayerName({
  username,
  level,
  owner,
  badges = [],
  link = true,
  className = "",
}: {
  username: string;
  level: number;
  owner?: boolean;
  badges?: string[];
  link?: boolean;
  className?: string;
}) {
  const r = rankFor(level, owner);
  const name = (
    <span className="font-semibold" style={{ color: level >= 10 || owner ? r.color : "#eef0fa" }}>
      {username}
    </span>
  );
  return (
    <span translate="no" className={`notranslate inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <RankTag level={level} owner={owner} size="xs" />
      {link ? (
        <Link href={`/u/${username}`} className="hover:underline truncate">
          {name}
        </Link>
      ) : (
        name
      )}
      <Badges badges={badges} max={2} />
    </span>
  );
}

const SUIT: Record<string, { color: string; four: string }> = {
  s: { color: "#111827", four: "#111827" },
  c: { color: "#111827", four: "#15803d" },
  h: { color: "#dc2626", four: "#dc2626" },
  d: { color: "#dc2626", four: "#1d4ed8" },
};

/** True for a four-colour deck (clubs green, diamonds blue). Set by the settings provider. */
export const FourColorCtx = createContext(false);

export const CARD_DIMS = { sm: "w-9 h-12 text-sm", md: "w-12 h-[66px] text-lg", lg: "w-16 h-[88px] text-2xl" } as const;

export function PlayingCard({
  card,
  size = "md",
  dim = false,
  className = "",
}: {
  card: string;
  size?: "sm" | "md" | "lg";
  dim?: boolean;
  className?: string;
}) {
  const four = useContext(FourColorCtx);
  const dims = CARD_DIMS[size];
  if (card === "??") {
    return (
      <div
        className={`${dims} ${className} rounded-lg border-2 border-white/80 shadow-lg`}
        style={{ background: "repeating-linear-gradient(45deg,#7a45f0,#7a45f0 5px,#5b2fc4 5px,#5b2fc4 10px)" }}
      >
        <div className="w-full h-full flex items-center justify-center font-display text-white/90 text-xs">RB</div>
      </div>
    );
  }
  const rank = card[0] === "T" ? "10" : card[0];
  const s = SUIT[card[1]];
  return (
    <div
      translate="no"
      className={`notranslate ${dims} ${className} rounded-lg bg-white shadow-lg flex flex-col items-center justify-center leading-none ${dim ? "opacity-40" : ""}`}
      style={{ color: four ? s.four : s.color }}
    >
      <span className="font-display">{rank}</span>
      <SuitIcon suit={card[1]} className="mt-0.5" />
    </div>
  );
}

export function usePoll(fn: () => Promise<void> | void, ms: number, deps: unknown[] = []) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (!alive) return;
      if (document.visibilityState === "visible") {
        try {
          await ref.current();
        } catch {}
      }
      t = setTimeout(loop, ms);
    };
    void loop();
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps]);
}

/** Width and height of an element, kept up to date as it resizes. Pass the returned setter as the element's ref. */
export function useSize<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, size] as const;
}

export function useNow(ms = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function Modal({
  open,
  onClose,
  children,
  title,
  wide = false,
}: {
  open: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  title?: string;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className={`panel w-full ${wide ? "max-w-xl" : "max-w-md"} p-5 sm:p-6 pop max-h-[92dvh] overflow-y-auto no-scrollbar`}
        onClick={(e) => e.stopPropagation()}
      >
        {title && <h2 className="font-display text-2xl mb-4">{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function shortAddr(a: string | null | undefined) {
  if (!a) return "";
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}

export function Toast({ msg, kind = "error", onDone }: { msg: string | null; kind?: "error" | "ok"; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 4500);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div
      className={`fixed top-[104px] left-1/2 -translate-x-1/2 z-[80] max-w-[calc(100vw-24px)] w-max px-4 py-2 rounded-xl text-sm font-semibold shadow-2xl pop pointer-events-none ${kind === "error" ? "bg-red-600 text-white" : "bg-emerald-500 text-black"}`}
    >
      {msg}
    </div>
  );
}

/** Faint "rankedbet.com" mark for anything people screenshot: tables, charts, profiles. */
export function Watermark({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`pointer-events-none select-none absolute font-bold tracking-tight whitespace-nowrap leading-none ${className}`}>
      rankedbet<span className="opacity-80">.com</span>
    </span>
  );
}
