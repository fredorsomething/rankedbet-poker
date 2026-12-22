"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useState, type CSSProperties } from "react";
import { ACTION_MS, CHIP, fmtChips, fmtUsd, isFree, type Currency, type TableDef } from "@/lib/config";
import type { TableView } from "@/lib/poker/engine";
import { BOT_INFO, BOT_LEVELS, botLevelOf, type BotLevel } from "@/lib/poker/botIds";
import { bestHand } from "@/lib/poker/evaluator";
import { useApp } from "./Providers";
import { useMyTables } from "./MyTables";
import { ChipIcon, Chips, ChipsPair, useFreeChips } from "./FreeChips";
import { spendableOf, useDeposit, useSigner, useWallet } from "./hooks";
import { PRESETS, useSettings } from "./Settings";
import { Usdc, UsdcIcon, UsdcPair } from "./Usdc";
import { CARD_DIMS, Modal, PlayingCard, RankTag, Toast, useNow, usePoll, useSize } from "./ui";
import {
  IconArrowLeft,
  IconArrowsMaximize,
  IconArrowRight,
  IconCheck,
  IconHistory,
  IconLayoutGrid,
  IconLink,
  IconRobot,
  IconUserPlus,
  IconX,
} from "@tabler/icons-react";
import { Avatar } from "./icons";

type Resp = { view: TableView; serverTime: number };
type Seat = NonNullable<TableView["seats"][number]>;
type CardSize = keyof typeof CARD_DIMS;
/** Something to do automatically when your turn comes, picked while you wait. */
type PreKind = "fold" | "checkfold" | "check" | "call" | "callany";
type Pre = { kind: PreKind; hand: number; phase: string; amount: number };
/** page: /table/[id]. multi: the big table in the multi-table view. tile: one table in the multi-table grid. */
export type Variant = "page" | "multi" | "tile";

/** How amounts render at this table: its currency, or big blinds if the player prefers. */
const UnitCtx = createContext<{ currency: Currency; bb: number; inBB: boolean }>({ currency: "usdc", bb: 1, inBB: false });

const fmtBB = (v: number, bb: number) => `${+(v / bb).toFixed(v % bb === 0 ? 0 : 1)} BB`;

/** `tone` colours the amount: green for real money, gold for free chips. */
function Money({ v, className = "", tone = false }: { v: number; className?: string; tone?: boolean }) {
  const u = useContext(UnitCtx);
  if (tone) className = `${u.currency === "chips" ? "text-gold" : "text-win"} ${className}`;
  if (u.inBB) return <span className={className}>{fmtBB(v, u.bb)}</span>;
  return u.currency === "chips" ? <Chips v={v} className={className} /> : <Usdc v={v} className={className} />;
}

/* ---------- geometry: seats around a pill-shaped table that fills the space it's given ---------- */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Seat angles in degrees, clockwise from the bottom (you). */
function anglesFor(n: number, portrait: boolean) {
  if (n === 2) return [90, 270];
  if (n === 6) return portrait ? [90, 145, 215, 270, 325, 35] : [90, 150, 210, 270, 330, 30];
  return Array.from({ length: n }, (_, k) => 90 + (360 / n) * k);
}

/** Distance from the centre to the edge of a stadium (pill) with half-sizes a × b, along angle `deg`. */
function stadiumPoint(deg: number, a: number, b: number) {
  const dx = Math.cos((deg * Math.PI) / 180);
  const dy = Math.sin((deg * Math.PI) / 180);
  // rotate so the straight edges run horizontally
  const [ux, uy, A, B] = a >= b ? [dx, dy, a, b] : [dy, dx, b, a];
  const flat = A - B;
  let t: number;
  const tFlat = Math.abs(uy) > 1e-6 ? B / Math.abs(uy) : Infinity;
  if (Math.abs(tFlat * ux) <= flat) t = tFlat;
  else {
    const c = Math.sign(ux) * flat; // centre of the rounded end
    const dc = ux * c;
    t = dc + Math.sqrt(dc * dc - c * c + B * B);
  }
  return { x: t * dx, y: t * dy };
}

function layout(w: number, h: number, n: number, tile: boolean) {
  const portrait = h > w * 1.05;
  const s = clamp(portrait ? Math.min(w / 520, h / 700) : Math.min(w / 900, h / 520), 0.6, tile ? 0.95 : 1.15);
  const top = 60 * s; // room for the top seat's cards
  const bottom = 40 * s;
  let rx = w / 2 - 70 * s; // half a seat box, so side seats stay on screen
  let ry = (h - top - bottom) / 2;
  if (portrait) {
    ry = Math.min(ry, rx * 1.45);
    rx = Math.min(rx, ry / 1.05);
  } else {
    rx = Math.min(rx, ry * 2.3);
    ry = Math.min(ry, rx / 1.55);
  }
  const cx = w / 2;
  const cy = top + (h - top - bottom) / 2;
  const seats = anglesFor(n, portrait).map((a) => {
    const p = stadiumPoint(a, rx, ry);
    return { x: cx + p.x, y: cy + p.y };
  });
  return { portrait, s, rx, ry, cx, cy, seats };
}

/* ---------- sound ---------- */

let audio: AudioContext | null = null;
function turnBeep() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const t = audio.currentTime;
    [784, 1047].forEach((f, i) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const at = t + i * 0.13;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      o.connect(g).connect(audio!.destination);
      o.start(at);
      o.stop(at + 0.3);
    });
  } catch {}
}

/* ---------- the table ---------- */

export default function PokerTable({ def, variant = "page", onClose }: { def: TableDef; variant?: Variant; onClose?: () => void }) {
  const tile = variant === "tile";
  const myTables = useMyTables();
  const { rememberTable } = myTables;
  useEffect(() => {
    if (!tile) rememberTable(def.id, def.name); // powers "Rejoin" in the lobby and the My tables menu
  }, [tile, def.id, def.name, rememberTable]);
  const { api, me, authenticated, login, refreshMe } = useApp();
  const { settings } = useSettings();
  const free = isFree(def);
  const { info, refresh: refreshWallet } = useWallet();
  const sign = useSigner();
  const [view, setView] = useState<TableView | null>(null);
  const [offset, setOffset] = useState(0);
  // what was on the table when we first loaded it, so we don't animate cards that were already out
  const [base, setBase] = useState<{ hand: number; board: number; done: boolean } | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: "error" | "ok" } | null>(null);
  const [buyinSeat, setBuyinSeat] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [botSeat, setBotSeat] = useState<number | null>(null);
  const [pre, setPre] = useState<Pre | null>(null);
  const [stageRef, size] = useSize<HTMLDivElement>();
  const now = useNow(200);

  const load = useCallback(async () => {
    const r = await api<Resp>(`/api/tables/${def.id}`);
    setOffset(r.serverTime - Date.now());
    setView(r.view);
    setBase((b) => b ?? { hand: r.view.handNo, board: r.view.board.length, done: r.view.phase === "complete" });
  }, [api, def.id]);
  usePoll(load, 1000, [authenticated, me?.id]);

  const fail = (e: unknown) => setToast({ msg: (e as Error).message, kind: "error" });

  async function doAction(action: string, amount = 0) {
    setBusy(true);
    try {
      const r = await api<{ view: TableView }>(`/api/tables/${def.id}/action`, { method: "POST", json: { action, amount } });
      setView(r.view);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function leaveTable() {
    setBusy(true);
    try {
      const r = await api<{ cashedOut: number; view: TableView }>(`/api/tables/${def.id}/leave`, { method: "POST" });
      setView(r.view);
      setToast({
        msg:
          r.cashedOut > 0
            ? free
              ? `${fmtChips(r.cashedOut)} chips are back in your chip balance`
              : `${fmtUsd(r.cashedOut)} is on its way back to your wallet`
            : "You'll leave after this hand",
        kind: "ok",
      });
      if (free) void refreshMe();
      else setTimeout(() => void refreshWallet(), 6000);
      void myTables.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function sitout(v: boolean) {
    try {
      const r = await api<{ view: TableView }>(`/api/tables/${def.id}/sitout`, { method: "POST", json: { sitout: v } });
      setView(r.view);
    } catch (e) {
      fail(e);
    }
  }

  async function bot(method: "POST" | "DELETE", seat: number, level?: BotLevel) {
    setBusy(true);
    try {
      const r = await api<{ view: TableView }>(`/api/tables/${def.id}/bots`, { method, json: { seat, level } });
      setView(r.view);
      setBotSeat(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function invite() {
    const how = await shareTable(def);
    if (how === "copied") setToast({ msg: "Invite link copied. Send it to your friends!", kind: "ok" });
    else if (how === "failed") setToast({ msg: "Couldn't copy the link. Copy it from the address bar instead.", kind: "error" });
  }

  async function buyIn(seat: number, amount: number) {
    setBusy(true);
    try {
      if (free) {
        // free chips: no transaction to sign, you're seated straight away
        await api(`/api/tables/${def.id}/buyin`, { method: "POST", json: { seat, amount } });
        setBuyinSeat(null);
        setToast({ msg: "You're in. Good luck!", kind: "ok" });
        void load();
        void refreshMe();
        void myTables.refresh();
        return;
      }
      const prep = await api<{ depositId: string; transaction: string }>(`/api/tables/${def.id}/buyin`, {
        method: "POST",
        json: { seat, amount },
      });
      const signed = await sign(prep.transaction);
      setToast({ msg: "Confirming on Solana…", kind: "ok" });
      const r = await api<{ seated: boolean; signature: string }>(`/api/tables/${def.id}/buyin`, {
        method: "PUT",
        json: { depositId: prep.depositId, signedTransaction: signed },
      });
      setBuyinSeat(null);
      setToast({ msg: r.seated ? "You're in. Good luck!" : "Seat was taken, so your buy-in was refunded", kind: r.seated ? "ok" : "error" });
      void load();
      void refreshWallet();
      void myTables.refresh();
    } catch (e) {
      fail(e);
      void load();
    } finally {
      setBusy(false);
    }
  }

  const n = def.maxSeats;
  const mySeat = view?.mySeat ?? -1;
  const rot = mySeat >= 0 ? mySeat : 0;
  const me_ = mySeat >= 0 ? view?.seats[mySeat] : null;
  // free tables: the next empty seat round from you calls a bot, the others invite people
  const nextBotSeat = free && me_ ? Array.from({ length: n }, (_, k) => (rot + k) % n).find((i) => !view!.seats[i]) : undefined;
  const myTurn = !!view?.legal;
  const msLeft = view?.deadline ? Math.max(0, view.deadline - (now + offset)) : 0;

  const myHole = me_?.hole;
  const board = view?.board;
  const myHand = useMemo(() => {
    if (!myHole || myHole[0] === "??" || !board) return null;
    if (board.length < 3) return def.game !== "plo" && myHole[0][0] === myHole[1][0] ? "Pocket pair" : null;
    return bestHand(def.game, myHole, board).name;
  }, [myHole, board, def.game]);
  const handLabel = settings.handStrength && me_ && !me_.folded ? myHand : null;

  // pre-actions: only for the betting round they were picked in, and only while the bet you'd face is unchanged
  const betting = !!view && ["preflop", "flop", "turn", "river"].includes(view.phase);
  const canPre = !!me_ && betting && me_.status === "active" && me_.inHand && !me_.folded && !me_.allIn && !myTurn;
  const facing = me_ && view ? Math.min(Math.max(0, view.currentBet - me_.bet), me_.stack) : 0;
  const preOn =
    canPre &&
    pre &&
    pre.hand === view!.handNo &&
    pre.phase === view!.phase &&
    (pre.kind === "check" ? facing === 0 : pre.kind === "call" ? facing === pre.amount : true)
      ? pre.kind
      : null;
  const firePre = useEffectEvent((legal: NonNullable<TableView["legal"]>) => {
    const p = pre;
    setPre(null);
    if (!p || !view || p.hand !== view.handNo || p.phase !== view.phase) return;
    const action =
      p.kind === "fold" || p.kind === "checkfold"
        ? legal.canCheck
          ? "check"
          : "fold"
        : p.kind === "check"
          ? legal.canCheck
            ? "check"
            : null
          : p.kind === "call"
            ? !legal.canCheck && legal.toCall === p.amount
              ? "call"
              : null
            : legal.canCheck
              ? "check"
              : "call";
    if (action) void doAction(action);
  });
  const legalNow = view?.legal ?? null;
  useEffect(() => {
    if (!legalNow || !pre) return;
    const t = setTimeout(() => firePre(legalNow), 120);
    return () => clearTimeout(t);
  }, [legalNow, pre]);

  // a beep and a tab-title nudge when it becomes your turn
  useEffect(() => {
    if (myTurn && settings.turnSound) turnBeep();
  }, [myTurn, settings.turnSound]);
  useEffect(() => {
    if (tile || !myTurn) return;
    const prev = document.title;
    document.title = `(Your turn) ${def.name}`;
    return () => {
      document.title = prev;
    };
  }, [tile, myTurn, def.name]);

  const winnerSeats = new Set((view?.phase === "complete" ? view.winners : []).map((w) => w.seat));
  const L = size.w > 0 && size.h > 0 ? layout(size.w, size.h, n, tile) : null;
  const anim = settings.animations;
  const dealAnim = anim && !!base && !!view && view.handNo !== base.hand;
  const revealAnim = anim && !!base && !!view && !(view.handNo === base.hand && base.done);

  // deal order: the n-th player in the hand (going round from you) gets their cards n × 70ms later
  const dealRank = new Map<number, number>();
  if (view) {
    let r = 0;
    for (let k = 0; k < n; k++) {
      const i = (rot + k) % n;
      if (view.seats[i]?.hole) dealRank.set(i, r++);
    }
  }
  const inHandCount = dealRank.size;

  const leaveBtn = me_ && (
    <button
      className={`btn btn-red whitespace-nowrap ${tile ? "!py-0.5 !px-2 text-xs" : "!py-1 !px-2.5 text-xs sm:text-sm"}`}
      disabled={busy || me_.leaving}
      onClick={leaveTable}
      title={free ? "Leave the table; your chips go back to your chip balance" : "Leave the table; your stack goes back to your wallet"}
    >
      {me_.leaving ? (
        "Leaving…"
      ) : (
        <>
          {free ? "Leave" : "Cash out"}{" "}
          <span className={tile ? "hidden" : ""}>
            <UnitCtx.Provider value={{ currency: def.currency, bb: def.bb, inBB: false }}>
              <Money v={me_.stack} />
            </UnitCtx.Provider>
          </span>
        </>
      )}
    </button>
  );

  const blinds = free ? <ChipsPair a={def.sb} b={def.bb} /> : <UsdcPair a={def.sb} b={def.bb} />;

  return (
    <UnitCtx.Provider value={{ currency: def.currency, bb: def.bb, inBB: settings.units === "bb" }}>
      <div
        className={
          tile
            ? `panel h-full min-h-0 flex flex-col overflow-hidden transition-[border-color,box-shadow] ${myTurn ? "!border-gold shadow-[0_0_0_1px_#ffb800,0_0_24px_rgba(255,184,0,.3)]" : ""}`
            : "h-full min-h-0 flex flex-col"
        }
      >
        {/* header */}
        {tile ? (
          <div className="flex items-center gap-2 px-2.5 h-9 shrink-0 border-b border-line/60">
            <Link href={`/table/${def.id}`} className="font-display text-[15px] leading-none hover:text-gold truncate" title="Open the full table">
              {def.name}
            </Link>
            <span className="text-[11px] text-muted whitespace-nowrap max-sm:hidden">{blinds}</span>
            <div className="ml-auto flex items-center gap-1">
              <Link
                href={`/table/${def.id}`}
                className="icon-btn !h-6 !min-w-6 !px-1.5 text-xs"
                title="Play just this table"
                aria-label={`Play just ${def.name}`}
              >
                <IconArrowsMaximize size={13} stroke={2.2} />
              </Link>
              {leaveBtn}
              {onClose && (
                <button className="icon-btn !h-6 !min-w-6 !px-1.5 text-xs" onClick={onClose} title="Remove from this view">
                  <IconX size={13} stroke={2.4} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-4 h-11 shrink-0 border-b border-line/60">
            {variant === "page" && (
              <Link href="/" className="icon-btn" title="Back to the lobby">
                <IconArrowLeft size={17} />
                <span className="max-sm:hidden ml-1 text-sm font-display">Lobby</span>
              </Link>
            )}
            {/* one line: name, then the table's details, all centred on the same axis */}
            <div className="min-w-0 flex items-center gap-2.5 text-[13px] whitespace-nowrap overflow-hidden">
              <span className="font-semibold text-[15px] sm:text-base text-white truncate">{def.name}</span>
              <span className="flex items-center gap-1.5 text-muted">
                <span className="text-white/80">{def.game === "plo" ? "PLO" : "NLH"}</span>
                <span className="text-white/25">·</span>
                {blinds}
                <span className="max-md:hidden flex items-center gap-1.5">
                  <span className="text-white/25">·</span>
                  Buy-in {free ? <ChipsPair a={def.minBuyin} b={def.maxBuyin} sep="–" /> : <UsdcPair a={def.minBuyin} b={def.maxBuyin} sep="–" />}
                  <span className="text-white/25">·</span>
                  {free ? "Play money" : "0% rake"}
                </span>
              </span>
            </div>
            <div className="ml-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
              {def.private && def.code && <InviteButton id={def.id} code={def.code} />}
              <button className="icon-btn xl:hidden" onClick={() => setShowLog(true)} title="Hand log and fairness">
                <IconHistory size={18} stroke={1.8} />
              </button>
              {variant === "page" && (
                <Link href="/multi" className="icon-btn max-sm:hidden" title="Multi-table: play several tables at once">
                  <IconLayoutGrid size={18} stroke={1.8} />
                </Link>
              )}
              {leaveBtn}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 flex flex-col">
            {/* the table */}
            <div ref={stageRef} className="flex-1 min-h-0 relative overflow-hidden">
              {L && (
                <>
                  <div className="felt absolute rounded-[999px]" style={{ left: L.cx - L.rx, top: L.cy - L.ry, width: L.rx * 2, height: L.ry * 2 }} />
                  <div
                    className="absolute font-bold text-white/[.07] tracking-tight select-none pointer-events-none whitespace-nowrap"
                    style={{ left: L.cx, top: L.cy + 62 * L.s, transform: "translate(-50%,-50%)", fontSize: Math.max(13, Math.min(L.rx * 0.16, 44)) }}
                  >
                    rankedbet.com
                  </div>

                  {/* pot, board, result */}
                  <div
                    className="absolute flex flex-col items-center gap-1.5"
                    style={{ left: L.cx, top: L.cy, transform: `translate(-50%,-50%) scale(${L.s})` }}
                  >
                    <div className="h-7 flex items-center">
                      {view && view.pot > 0 && (
                        <div className="bg-black/45 rounded-full px-3.5 py-0.5 font-display text-gold text-[17px] whitespace-nowrap">
                          Pot <Money v={view.pot} tone />
                        </div>
                      )}
                      {/* shown above the board so it never sits on the watermark below it */}
                      {view?.phase === "waiting" && (
                        <div className="bg-black/35 rounded-full px-3.5 py-0.5 text-white/75 text-sm font-semibold whitespace-nowrap">
                          {view.seats.filter((s) => s && s.status === "active").length < 2 ? "Waiting for players…" : "Next hand starting…"}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1.5 h-[66px]">
                      {Array.from({ length: 5 }).map((_, j) => {
                        const c = view?.board[j];
                        if (!c || !view) return <div key={j} className="w-12 h-[66px] rounded-lg border border-white/[.07] bg-black/10" />;
                        const fresh = anim && !!base && !(view.handNo === base.hand && j < base.board);
                        return <FlipCard key={`${view.handNo}-${j}`} card={c} size="md" flip={fresh} delay={j < 3 ? j * 0.13 : 0} />;
                      })}
                    </div>
                    <div className="h-7 relative w-full flex justify-center">
                      {view?.phase === "complete" && view.winners.length > 0 && (
                        <div className="absolute top-0 bg-black/60 rounded-xl px-3.5 py-1 text-center pop whitespace-nowrap">
                          {view.winners.map((w) => (
                            <div key={w.seat} className="font-display text-win text-[15px] leading-tight">
                              {w.username} wins <Money v={w.amount} />
                              {w.hand && <span className="text-white/80 font-sans text-xs"> · {w.hand}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* seats and bets */}
                  {Array.from({ length: n }).map((_, k) => {
                    const i = (rot + k) % n;
                    const p = L.seats[k];
                    const s = view?.seats[i];
                    const isMe = i === mySeat;
                    const upper = p.y < L.cy - 1;
                    // bets sit between the seat and the middle; yours goes beside your cards
                    const bet =
                      k === 0
                        ? { x: p.x + 100 * L.s, y: p.y - 30 * L.s }
                        : { x: p.x + (L.cx - p.x) * (upper ? 0.34 : 0.38), y: p.y + (L.cy - p.y) * (upper ? 0.34 : 0.38) };
                    const rank = dealRank.get(i) ?? 0;
                    return (
                      <div key={i}>
                        <div className="absolute z-10 w-[112px] h-[46px]" style={{ left: p.x, top: p.y, transform: `translate(-50%,-50%) scale(${L.s})` }}>
                          {s ? (
                            <SeatView
                              s={s}
                              handNo={view!.handNo}
                              isTurn={view?.toAct === i}
                              isMe={isMe}
                              isWinner={winnerSeats.has(i)}
                              dealer={view?.button === i && view.phase !== "waiting"}
                              timerPct={view?.toAct === i ? msLeft / ACTION_MS : 0}
                              cardSize={isMe ? (tile ? "md" : "lg") : "sm"}
                              deal={dealAnim ? { dx: (L.cx - p.x) / L.s, dy: (L.cy - p.y) / L.s + 50, rank, count: inHandCount } : null}
                              reveal={revealAnim}
                              onRemoveBot={free && me_ && botLevelOf(s.userId) && !s.leaving ? () => void bot("DELETE", i) : undefined}
                            />
                          ) : mySeat < 0 ? (
                            <button
                              className="absolute inset-0 rounded-xl border-2 border-dashed border-white/25 bg-black/35 text-white/75 font-display text-lg hover:border-gold hover:text-gold transition"
                              onClick={() => (authenticated ? (me?.username ? setBuyinSeat(i) : null) : login())}
                            >
                              SIT
                            </button>
                          ) : i === nextBotSeat ? (
                            <button
                              className={`${EMPTY_SEAT} border-violet/60 text-[#c4b5fd] hover:border-violet hover:text-white`}
                              onClick={() => setBotSeat(i)}
                            >
                              <IconRobot size={16} stroke={2} className="shrink-0" />
                              Call bot
                            </button>
                          ) : (
                            <button
                              className={`${EMPTY_SEAT} border-white/20 text-white/65 hover:border-gold hover:text-gold`}
                              onClick={() => void invite()}
                              title="Share a link to this table"
                            >
                              <IconUserPlus size={15} stroke={2} className="shrink-0" />
                              Invite players
                            </button>
                          )}
                        </div>
                        {s && s.bet > 0 && (
                          <div className="absolute z-[5] pop" style={{ left: bet.x, top: bet.y, transform: `translate(-50%,-50%) scale(${L.s})` }}>
                            <div className="flex items-center gap-1 bg-black/60 rounded-full pl-1 pr-2 py-0.5 whitespace-nowrap">
                              {free ? <ChipIcon className="text-[15px]" /> : <UsdcIcon className="text-[15px]" />}
                              <span className={`font-display text-[13px] ${free ? "text-white" : "text-win"}`}>
                                {settings.units === "bb" ? fmtBB(s.bet, def.bb) : free ? fmtChips(s.bet) : fmtUsd(s.bet).replace("$", "")}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {/* controls: fixed height so the table doesn't jump when it's your turn */}
            <div className={`shrink-0 ${!me_ && !myTurn ? "h-auto" : tile ? "h-[104px]" : "h-[132px]"} ${tile ? "p-1.5 pt-0" : "px-2 pb-2 sm:px-4 sm:pb-3"}`}>
              {myTurn && view?.legal ? (
                <ActionBar
                  key={`${view.handNo}-${view.phase}-${view.currentBet}`}
                  legal={view.legal}
                  bb={def.bb}
                  busy={busy}
                  onAct={doAction}
                  msLeft={msLeft}
                  hand={handLabel}
                  tile={tile}
                />
              ) : (
                <div className={`panel h-full flex items-center gap-2 ${tile ? "px-2.5 py-1.5 text-xs" : "px-3 sm:px-4 py-2.5 text-sm"}`}>
                  {me_ ? (
                    <div className={`flex-1 min-w-0 h-full flex flex-col justify-center ${tile ? "gap-1" : "gap-2"}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="min-w-0">
                          <div className="text-muted leading-snug">
                            {me_.status === "sitout"
                              ? "You're sitting out."
                              : me_.status === "reserved"
                                ? "Buying in…"
                                : me_.inHand && !me_.folded
                                  ? "Waiting for your turn…"
                                  : "Waiting for the next hand…"}
                          </div>
                          {handLabel && <div className={`font-display text-gold ${tile ? "text-sm" : "text-lg"} leading-tight truncate`}>{handLabel}</div>}
                        </div>
                        <div className="ml-auto shrink-0">
                          {me_.status === "sitout" && (
                            <button
                              className={`btn btn-green whitespace-nowrap ${tile ? "!py-1 !px-2.5 text-xs" : "!py-1.5 text-sm"}`}
                              onClick={() => sitout(false)}
                            >
                              I&apos;m back
                            </button>
                          )}
                          {me_.status === "active" && (
                            <button
                              className={`btn btn-dark whitespace-nowrap ${tile ? "!py-1 !px-2.5 text-xs" : "!py-1.5 text-sm"}`}
                              onClick={() => sitout(true)}
                            >
                              Sit out
                            </button>
                          )}
                        </div>
                      </div>
                      {canPre && (
                        <div className={`grid grid-cols-3 gap-1.5 shrink-0 ${tile ? "h-7" : "h-9"}`}>
                          {(facing > 0
                            ? ([
                                ["fold", "Fold"],
                                [
                                  "call",
                                  <>
                                    Call <Money v={facing} />
                                  </>,
                                ],
                                ["callany", "Call any"],
                              ] as [PreKind, React.ReactNode][])
                            : ([
                                ["checkfold", "Check/Fold"],
                                ["check", "Check"],
                                ["callany", "Call any"],
                              ] as [PreKind, React.ReactNode][])
                          ).map(([k, label]) => {
                            const on = preOn === k;
                            return (
                              <button
                                key={k}
                                type="button"
                                aria-pressed={on}
                                title="Do this automatically when it's your turn"
                                onClick={() => setPre(on ? null : { kind: k, hand: view!.handNo, phase: view!.phase, amount: facing })}
                                className={`flex items-center justify-center gap-1.5 min-w-0 rounded-lg border px-1.5 font-semibold whitespace-nowrap transition-colors ${
                                  tile ? "text-[11px]" : "text-xs sm:text-sm"
                                } ${on ? "border-gold bg-gold/15 text-white" : "border-line bg-panel2 text-[#c9cbe0] hover:text-white hover:border-[#3a3f58]"}`}
                              >
                                <span
                                  className={`shrink-0 w-3.5 h-3.5 rounded-[4px] border-2 grid place-items-center ${on ? "border-gold bg-gold" : "border-white/35"}`}
                                >
                                  {on && <IconCheck size={11} stroke={3.4} className="text-[#2a1a00]" />}
                                </span>
                                <span className="truncate">{label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : authenticated ? (
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-muted leading-none">
                      <span>
                        Pick an open <b className="text-white font-semibold">SIT</b> spot to buy in.
                      </span>
                      {free ? (
                        <>
                          <span>You have</span>
                          <Chips v={me?.playChips ?? 0} className="text-white font-semibold" />
                          <span>free chips.</span>
                          <ClaimLink onResult={(msg, kind) => setToast({ msg, kind })} />
                        </>
                      ) : (
                        <>
                          <span>You have</span>
                          {info ? <Usdc v={spendableOf(info)} className="text-win font-semibold" /> : <span>…</span>}
                          <span>USDC.</span>
                          <DepositLink className="text-gold hover:underline">Deposit</DepositLink>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <span className="text-muted">You&apos;re watching.</span>
                      <button className={`btn btn-violet ml-auto whitespace-nowrap ${tile ? "!py-1 !px-2.5 text-xs" : "!py-1.5 text-sm"}`} onClick={login}>
                        Sign in to play
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* hand log and fairness: a side column on wide screens, a popup otherwise */}
          {!tile && (
            <aside className="hidden xl:flex flex-col w-[240px] shrink-0 gap-3 py-4 pr-4 pl-1">
              <HandLog view={view} defId={def.id} />
            </aside>
          )}
        </div>

        <Modal open={showLog} onClose={() => setShowLog(false)} title="Hand log">
          <div className="space-y-3">
            <HandLog view={view} defId={def.id} />
            <button className="btn btn-dark w-full" onClick={() => setShowLog(false)}>
              Close
            </button>
          </div>
        </Modal>

        <Modal open={botSeat !== null} onClose={() => !busy && setBotSeat(null)} title="Call a bot">
          <div className="space-y-2">
            {BOT_LEVELS.map((l) => (
              <button
                key={l}
                disabled={busy}
                onClick={() => botSeat !== null && void bot("POST", botSeat, l)}
                className="w-full flex items-center gap-3 rounded-xl border border-line bg-panel2 px-3.5 py-3 text-left hover:border-white/30 transition-colors disabled:opacity-50"
              >
                <Avatar a={BOT_INFO[l].avatar} size={26} />
                <span className="min-w-0">
                  <span className="block font-semibold" style={{ color: BOT_INFO[l].color }}>
                    {BOT_INFO[l].label}
                  </span>
                  <span className="block text-[13px] text-muted">{BOT_INFO[l].blurb}</span>
                </span>
              </button>
            ))}
            <p className="text-xs text-muted pt-1">Bots only see their own cards. Hands earn XP when at least two people are playing.</p>
          </div>
        </Modal>

        <UnitCtx.Provider value={{ currency: def.currency, bb: def.bb, inBB: false }}>
          <BuyInModal
            open={buyinSeat !== null}
            def={def}
            balance={free ? (me?.playChips ?? 0) : spendableOf(info)}
            busy={busy}
            onClose={() => !busy && setBuyinSeat(null)}
            onConfirm={(amt) => buyinSeat !== null && buyIn(buyinSeat, amt)}
          />
        </UnitCtx.Provider>
        <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
      </div>
    </UnitCtx.Provider>
  );
}

function HandLog({ view, defId }: { view: TableView | null; defId: string }) {
  return (
    <>
      <div className="flex-1 min-h-0 flex flex-col px-1">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted/80 mb-2">Hand log</div>
        <div className="space-y-1 text-[12.5px] text-[#8f93ad] overflow-y-auto no-scrollbar max-h-[50dvh] xl:max-h-none flex-1 min-h-0">
          {view?.log
            .slice()
            .reverse()
            .map((l, i) => (
              <div key={i} className={i === 0 ? "text-[#d4d6e6]" : ""}>
                {l}
              </div>
            ))}
          {!view?.log.length && <div className="text-muted">Nothing yet.</div>}
        </div>
      </div>
      <div className="px-1 pt-3 border-t border-white/[.06] text-[11px] text-muted/80 space-y-1.5 shrink-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted/80">Provably fair</div>
        {view?.seedHash && (
          <div>
            Hand #{view.handNo} commitment:
            <div className="font-mono break-all text-[#7d8199] line-clamp-2">{view.seedHash}</div>
          </div>
        )}
        {view?.lastHand && (
          <div>
            Hand #{view.lastHand.handNo} seed:
            <div className="font-mono break-all text-[#7d8199] line-clamp-2">{view.lastHand.seed}</div>
          </div>
        )}
        <Link href={`/fairness?table=${defId}`} className="text-gold/80 hover:text-gold hover:underline">
          Verify hands <IconArrowRight size={13} className="inline align-[-2px]" />
        </Link>
      </div>
    </>
  );
}

/** A card that can turn over from its back to its face when it appears. */
function FlipCard({ card, size, flip, delay = 0, dim = false }: { card: string; size: CardSize; flip: boolean; delay?: number; dim?: boolean }) {
  if (!flip || card === "??") return <PlayingCard card={card} size={size} dim={dim} />;
  return (
    <div className={`flip ${CARD_DIMS[size]}`}>
      <div className="flip-inner" style={{ "--delay": `${delay}s` } as CSSProperties}>
        <div className="flip-face">
          <PlayingCard card={card} size={size} dim={dim} />
        </div>
        <div className="flip-face flip-back">
          <PlayingCard card="??" size={size} />
        </div>
      </div>
    </div>
  );
}

/** Inline "Claim today's free chips" link, or when it's next available. */
function ClaimLink({ onResult }: { onResult: (msg: string, kind: "ok" | "error") => void }) {
  const { claimable, claim, busy } = useFreeChips();
  if (!claimable) return <span>More free chips at midnight UTC.</span>;
  return (
    <button
      className="text-[#c4b5fd] hover:underline disabled:opacity-50"
      disabled={busy}
      onClick={async () => {
        try {
          const r = await claim();
          if (r) onResult(`+${fmtChips(r.claimed)} free chips!`, "ok");
        } catch (e) {
          onResult((e as Error).message, "error");
        }
      }}
    >
      {busy ? "Claiming…" : "Claim today's free chips"}
    </button>
  );
}

function SeatView({
  s,
  handNo,
  isTurn,
  isMe,
  isWinner,
  dealer,
  timerPct,
  cardSize,
  deal,
  reveal,
  onRemoveBot,
}: {
  s: Seat;
  handNo: number;
  isTurn: boolean;
  isMe: boolean;
  isWinner: boolean;
  dealer: boolean;
  timerPct: number;
  cardSize: CardSize;
  /** fly the cards in from the middle: offset to the middle, and this seat's place in the deal */
  deal: { dx: number; dy: number; rank: number; count: number } | null;
  reveal: boolean;
  /** set when this seat is a bot you may send away */
  onRemoveBot?: () => void;
}) {
  const bot = botLevelOf(s.userId);
  const faded = (s.folded || s.status !== "active") && !isWinner;
  const showCards = s.hole && (!s.folded || isMe);
  // a status replaces the stack line; the last action sits beside the stack
  const status =
    s.status === "sitout" ? (s.sitoutReason === "disconnect" ? "Away" : "Sitting out") : s.status === "reserved" ? "Buying in…" : s.leaving ? "Leaving" : null;
  const action = status || s.allIn ? null : s.lastAction;
  return (
    <>
      {showCards && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 flex ${isMe ? (cardSize === "lg" ? "bottom-[30px]" : "bottom-[28px]") : "bottom-[30px]"} ${
            s.hole!.length > 2
              ? cardSize === "lg"
                ? "-space-x-6"
                : cardSize === "md"
                  ? "-space-x-4"
                  : "-space-x-3"
              : cardSize === "lg"
                ? "-space-x-5"
                : "-space-x-4"
          } ${s.folded ? "opacity-40" : ""}`}
        >
          {s.hole!.map((c, j) => {
            const delay = deal ? (j * deal.count + deal.rank) * 0.07 : 0;
            // fan the hand: two cards at ±7°, four (Omaha) spread a little wider
            const k = s.hole!.length;
            const mid = (k - 1) / 2;
            const angle = (j - mid) * (k > 2 ? 6 : 14);
            return (
              <div key={`${handNo}-${j}`} style={{ transform: `rotate(${angle}deg) translateY(${Math.abs(j - mid) * (k > 2 ? 2 : 2)}px)` }}>
                <div
                  className={deal ? "deal-in" : ""}
                  style={deal ? ({ "--dx": `${deal.dx}px`, "--dy": `${deal.dy}px`, "--delay": `${delay}s` } as CSSProperties) : undefined}
                >
                  {/* your cards turn over once dealt; others turn over when shown at showdown */}
                  <FlipCard
                    key={c === "??" ? "back" : "face"}
                    card={c}
                    size={cardSize}
                    flip={isMe ? !!deal : reveal}
                    delay={isMe && deal ? delay + 0.4 : 0}
                    dim={s.folded}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div
        className={`absolute inset-0 rounded-xl border-[1.5px] bg-[#12131d]/95 px-2 pb-[3px] flex flex-col justify-center ${faded ? "opacity-60" : ""} ${
          isWinner ? "border-win shadow-[0_0_22px_rgba(34,197,94,.6)]" : isTurn ? "border-gold turn-ring" : isMe ? "border-violet/70" : "border-[#2c2f45]"
        }`}
      >
        <div className="flex items-center gap-1 min-w-0">
          <Avatar a={s.avatar} size={13} />
          <span className="font-semibold text-[12px] leading-tight truncate">{s.username}</span>
        </div>
        <div className="mt-[3px] min-w-0 leading-none truncate">
          {status ? (
            <span className="text-[11px] font-semibold text-white/60">{status}</span>
          ) : (
            <span className="font-display text-gold text-[14px]">{s.allIn ? "ALL-IN" : <Money v={s.stack} tone />}</span>
          )}
        </div>
        {isTurn && (
          <div className="absolute left-1.5 right-1.5 bottom-[3px] h-[3px] rounded-full bg-black/60 overflow-hidden">
            <div
              className={`h-full transition-[width] duration-200 ease-linear ${timerPct < 0.25 ? "bg-red-500" : "bg-gold"}`}
              style={{ width: `${Math.min(100, timerPct * 100)}%` }}
            />
          </div>
        )}
      </div>
      {dealer && (
        <span className="absolute -right-2 -top-2 w-5 h-5 rounded-full bg-white text-black font-display text-[11px] flex items-center justify-center shadow z-10">
          D
        </span>
      )}
      <div className="absolute left-1.5 -bottom-[8px] z-10 scale-[.8] origin-left rounded-md bg-[#12131d] leading-none flex">
        {bot ? (
          <span
            className="rank-tag inline-flex items-center rounded-md text-[10px] px-1.5 py-[1px]"
            style={{ color: BOT_INFO[bot].color, background: `${BOT_INFO[bot].color}1a`, border: `1px solid ${BOT_INFO[bot].color}55` }}
          >
            [BOT]
          </span>
        ) : (
          <RankTag level={s.level} size="xs" />
        )}
      </div>
      {onRemoveBot && (
        <button
          className="absolute right-1 top-[19px] z-10 w-5 h-5 rounded-md grid place-items-center text-white/40 hover:text-white hover:bg-white/10"
          onClick={onRemoveBot}
          title={`Send ${s.username} away`}
          aria-label={`Send ${s.username} away`}
        >
          <IconX size={12} stroke={2.6} />
        </button>
      )}
      {action && (
        <div className="absolute right-1.5 -bottom-[8px] z-10 text-[9px] font-bold uppercase tracking-wide px-1.5 py-[2px] leading-none rounded-md bg-[#0b0c14] border border-white/15 text-white/80 whitespace-nowrap">
          {action}
        </div>
      )}
    </>
  );
}

/** Flashing yellow "your turn" bar that drains as your time runs out. */
function TurnBar({ msLeft, hand, tile }: { msLeft: number; hand: string | null; tile: boolean }) {
  const pct = clamp(msLeft / ACTION_MS, 0, 1);
  const hurry = msLeft < 5000;
  return (
    <div className={`relative shrink-0 ${tile ? "h-6" : "h-7"} rounded-lg overflow-hidden border border-gold bg-[#3a2a00]`}>
      <div
        className={`absolute inset-y-0 left-0 bg-gradient-to-r from-[#ffb800] to-[#ffd84d] transition-[width] duration-200 ease-linear ${hurry ? "turn-flash-fast" : "turn-flash"}`}
        style={{ width: `${pct * 100}%` }}
      />
      <div className="relative h-full flex items-center gap-2 px-2.5 font-display text-white [text-shadow:0_1px_2px_rgba(0,0,0,.85)]">
        <span className={tile ? "text-[13px]" : "text-[15px]"}>YOUR TURN</span>
        {hand && <span className="font-sans font-bold text-[11px] sm:text-xs truncate">{hand}</span>}
        <span className={`ml-auto ${tile ? "text-[13px]" : "text-[15px]"}`}>{Math.ceil(msLeft / 1000)}s</span>
      </div>
    </div>
  );
}

function ActionBar({
  legal,
  bb,
  busy,
  onAct,
  msLeft,
  hand,
  tile,
}: {
  legal: NonNullable<TableView["legal"]>;
  bb: number;
  busy: boolean;
  onAct: (a: string, amt?: number) => void;
  msLeft: number;
  hand: string | null;
  tile: boolean;
}) {
  const { settings } = useSettings();
  const u = useContext(UnitCtx);
  const chips = u.currency === "chips";
  const unit = chips ? CHIP : 1;
  const [amt, setAmt] = useState(legal.minRaiseTo);
  const [typed, setTyped] = useState<string | null>(null); // the amount box while you're typing in it
  const [confirming, setConfirming] = useState(false);
  // whole chips at free tables; all-in is always exact
  const fit = (v: number) => {
    const r = Math.round(v / unit) * unit;
    return v >= legal.maxRaiseTo ? legal.maxRaiseTo : Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, r));
  };
  const potAfterCall = legal.pot + legal.toCall;
  const presets: [string, number][] = [
    ["Min", legal.minRaiseTo],
    ...PRESETS[settings.presets].map(([l, f]) => [l, fit(legal.currentBet + potAfterCall * f)] as [string, number]),
    ["Max", legal.maxRaiseTo],
  ];
  const v = fit(amt);
  const isAllIn = v >= legal.maxRaiseTo;
  const per = u.inBB ? bb : 1e6; // what one unit in the amount box is worth
  const shown = typed ?? (u.inBB ? String(+(v / bb).toFixed(1)) : (v / 1e6).toFixed(chips ? 0 : 2));

  const raise = () => {
    if (isAllIn && settings.confirmAllIn && !confirming) {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 3000);
      return;
    }
    onAct(isAllIn ? "allin" : "raise", v);
  };
  const big = `!px-1 !py-0 h-full whitespace-nowrap overflow-hidden ${tile ? "text-sm" : "text-[15px] sm:text-lg"}`;

  return (
    <div className={`panel h-full flex flex-col ${tile ? "p-1.5 gap-1" : "p-2 gap-1.5"} border-gold/40`}>
      <TurnBar msLeft={msLeft} hand={hand} tile={tile} />
      <div className={`flex items-center gap-1 shrink-0 ${tile ? "h-7" : "h-8"}`}>
        {legal.canRaise ? (
          <>
            {presets.map(([l, val]) => (
              <button
                key={l}
                className={`chip-btn !py-0 h-full !px-2 sm:!px-2.5 text-[11px] sm:text-xs whitespace-nowrap ${val === v ? "!border-violet !bg-violet/20 !text-white" : ""}`}
                onClick={() => {
                  setAmt(val);
                  setTyped(null);
                }}
              >
                {l}
              </button>
            ))}
            {!tile && (
              <input
                type="range"
                min={legal.minRaiseTo}
                max={legal.maxRaiseTo}
                step={chips ? CHIP : Math.max(1, Math.floor(bb / 2))}
                value={v}
                onChange={(e) => {
                  setAmt(fit(Number(e.target.value)));
                  setTyped(null);
                }}
                className="flex-1 min-w-0 mx-1 accent-violet-500 max-sm:hidden"
                aria-label="Raise amount"
              />
            )}
            <div className={`relative ml-auto shrink-0 h-full ${tile ? "w-[76px]" : "w-[92px] sm:w-28"}`}>
              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted text-[11px] font-bold">
                {u.inBB ? "BB" : chips ? <ChipIcon /> : <UsdcIcon />}
              </span>
              <input
                inputMode="decimal"
                className="input h-full !py-0 !pl-7 !pr-2 font-display text-right text-sm"
                value={shown}
                aria-label="Raise to"
                onChange={(e) => {
                  setTyped(e.target.value);
                  const x = Number(e.target.value);
                  if (Number.isFinite(x)) setAmt(Math.round(x * per));
                }}
                onBlur={() => {
                  setTyped(null);
                  setAmt(fit(amt));
                }}
              />
            </div>
          </>
        ) : (
          <span className="text-xs text-muted px-1">You can&apos;t raise here, only call or fold.</span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2 flex-1 min-h-0">
        <button className={`btn btn-red ${big}`} disabled={busy} onClick={() => onAct("fold")}>
          FOLD
        </button>
        {legal.canCheck ? (
          <button className={`btn btn-green ${big}`} disabled={busy} onClick={() => onAct("check")}>
            CHECK
          </button>
        ) : (
          <button className={`btn btn-green ${big}`} disabled={busy} onClick={() => onAct("call")}>
            CALL <Money v={legal.toCall} />
          </button>
        )}
        {legal.canRaise ? (
          <button className={`btn ${confirming ? "btn-gold" : "btn-violet"} ${big}`} disabled={busy} onClick={raise}>
            {confirming ? (
              "SURE? ALL-IN"
            ) : (
              <>
                {isAllIn ? "ALL-IN" : legal.canCheck ? "BET" : "RAISE"} <Money v={v} />
              </>
            )}
          </button>
        ) : (
          <button className={`btn btn-dark ${big}`} disabled>
            RAISE
          </button>
        )}
      </div>
    </div>
  );
}

function BuyInModal({
  open,
  def,
  balance,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  def: TableDef;
  balance: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: (amount: number) => void;
}) {
  const max = Math.min(def.maxBuyin, balance);
  const [amt, setAmt] = useState(Math.min(def.maxBuyin, Math.max(def.minBuyin, Math.floor(def.maxBuyin / 2))));
  const v = Math.max(def.minBuyin, Math.min(max, amt));
  const enough = balance >= def.minBuyin;
  const free = isFree(def);
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title={`Buy in · ${def.name}`}>
      <div className="space-y-4">
        <div className="flex justify-between text-sm">
          <span className="text-muted">{free ? "Free chips" : "Wallet balance"}</span>
          <span className="font-display text-white">
            <Money v={balance} tone={!free} />
            {free ? "" : " USDC"}
          </span>
        </div>
        {enough ? (
          <>
            <div className="text-center font-display text-4xl text-gold">
              <Money v={v} tone />
            </div>
            <input
              type="range"
              min={def.minBuyin}
              max={max}
              step={def.bb}
              value={v}
              onChange={(e) => setAmt(Number(e.target.value))}
              className="w-full accent-violet-500"
            />
            <div className="flex justify-between text-xs text-muted">
              <span>
                Min <Money v={def.minBuyin} /> · {def.minBuyin / def.bb} BB
              </span>
              <span>
                Max <Money v={max} /> · {Math.floor(max / def.bb)} BB
              </span>
            </div>
            <p className="text-xs text-muted">{free ? "Play chips, no cash value." : "Your stack goes back to your wallet when you leave."}</p>
            <button className="btn btn-green w-full text-lg" disabled={busy} onClick={() => onConfirm(v)}>
              {busy ? (
                "Confirming…"
              ) : (
                <>
                  Buy in for <Money v={v} />
                </>
              )}
            </button>
          </>
        ) : free ? (
          <>
            <p className="text-muted">
              You need at least{" "}
              <b className="text-white">
                <Money v={def.minBuyin} />
              </b>{" "}
              free chips to sit here.
            </p>
            <div className="text-sm">
              <ClaimLink onResult={(msg) => setClaimMsg(msg)} />
            </div>
            {claimMsg && <div className="text-sm text-[#c4b5fd]">{claimMsg}</div>}
          </>
        ) : (
          <>
            <p className="text-muted">
              You need at least <b className="text-white">{fmtUsd(def.minBuyin)}</b> USDC to sit here.
            </p>
            <DepositLink className="btn btn-green w-full text-lg" onOpen={onClose}>
              Deposit USDC
            </DepositLink>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Opens the Glide deposit modal (any token or card, to USDC in the player's wallet). */
function DepositLink({ className, children, onOpen }: { className: string; children: React.ReactNode; onOpen?: () => void }) {
  const deposit = useDeposit();
  return (
    <button
      type="button"
      className={className}
      disabled={!deposit.ready}
      onClick={() => {
        if (!deposit.ready) return;
        onOpen?.(); // close our popup so only Glide's window is on screen
        deposit.open();
      }}
    >
      {children}
    </button>
  );
}

/** An empty seat once you're sitting: a button to fill it. */
const EMPTY_SEAT =
  "absolute inset-x-0 inset-y-1 rounded-xl border-[1.5px] border-dashed bg-black/40 flex items-center justify-center gap-1 text-[12px] font-semibold whitespace-nowrap transition-colors";

/** Share a table: the phone's share sheet on touch screens, otherwise the link goes to the clipboard. */
async function shareTable(def: Pick<TableDef, "id" | "code">): Promise<"shared" | "copied" | "failed"> {
  const url = `${window.location.origin}/table/${def.id}`;
  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    await navigator.share({ title: "Join my poker table", text: def.code ? `Code ${def.code}` : undefined, url }).catch(() => {});
    return "shared";
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Private tables: the code, and a button that copies the invite link. */
function InviteButton({ id, code }: { id: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if ((await shareTable({ id, code })) !== "copied") return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button onClick={copy} className="icon-btn !px-2 gap-1.5" title="Copy invite link">
      <IconLink size={16} stroke={1.9} />
      <span className="font-mono text-[13px] font-semibold tracking-wider">{copied ? "Copied" : code}</span>
    </button>
  );
}
