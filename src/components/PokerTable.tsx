"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CHIP, fmtChips, fmtUsd, isFree, type Currency, type TableDef } from "@/lib/config";
import type { TableView } from "@/lib/poker/engine";
import { evaluate } from "@/lib/poker/evaluator";
import { useApp } from "./Providers";
import { useMyTables } from "./MyTables";
import { ChipIcon, Chips, ChipsPair, useFreeChips } from "./FreeChips";
import { spendableOf, useDeposit, useSigner, useWallet } from "./hooks";
import { Modal, PlayingCard, RankTag, Toast, useNow, usePoll } from "./ui";

type Resp = { view: TableView; serverTime: number };

/** The table's currency, so every amount on screen renders as USDC or as free chips. */
const CurrencyCtx = createContext<Currency>("usdc");

function Money({ v, className = "" }: { v: number; className?: string }) {
  return useContext(CurrencyCtx) === "chips" ? <Chips v={v} className={className} /> : <span className={className}>{fmtUsd(v)}</span>;
}

const POS6 = [
  { x: 50, y: 98 },
  { x: 7, y: 74 },
  { x: 7, y: 24 },
  { x: 50, y: 1 },
  { x: 93, y: 24 },
  { x: 93, y: 74 },
];
// compact tables are narrow, so side seats sit on the rail edge instead of over the felt
const POS6_COMPACT = POS6.map((p) => ({ ...p, x: p.x < 50 ? 0 : p.x > 50 ? 100 : 50 }));
const POS2 = [
  { x: 50, y: 98 },
  { x: 50, y: 1 },
];

/** One poker table. `compact` is the smaller version used side by side in the multi-table view. */
export default function PokerTable({ def, compact = false, onClose }: { def: TableDef; compact?: boolean; onClose?: () => void }) {
  const myTables = useMyTables();
  const { rememberTable } = myTables;
  useEffect(() => {
    if (!compact) rememberTable(def.id); // powers the "Back to <table>" link in the dock
  }, [compact, def.id, rememberTable]);
  const { api, me, authenticated, login, refreshMe } = useApp();
  const free = isFree(def);
  const { info, refresh: refreshWallet } = useWallet();
  const sign = useSigner();
  const [view, setView] = useState<TableView | null>(null);
  const [offset, setOffset] = useState(0);
  const [toast, setToast] = useState<{ msg: string; kind: "error" | "ok" } | null>(null);
  const [buyinSeat, setBuyinSeat] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useNow(200);

  const load = useCallback(async () => {
    const r = await api<Resp>(`/api/tables/${def.id}`);
    setOffset(r.serverTime - Date.now());
    setView(r.view);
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

  async function buyIn(seat: number, amount: number) {
    setBusy(true);
    try {
      if (free) {
        // free chips: no transaction to sign, you're seated straight away
        await api(`/api/tables/${def.id}/buyin`, { method: "POST", json: { seat, amount } });
        setBuyinSeat(null);
        setToast({ msg: "You're in. Good luck! 🍀", kind: "ok" });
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
      setToast({ msg: r.seated ? "You're in. Good luck! 🍀" : "Seat was taken, so your buy-in was refunded", kind: r.seated ? "ok" : "error" });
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
  const pos = n === 2 ? POS2 : compact ? POS6_COMPACT : POS6;
  const mySeat = view?.mySeat ?? -1;
  const rot = mySeat >= 0 ? mySeat : 0;
  const me_ = mySeat >= 0 ? view?.seats[mySeat] : null;
  const myTurn = !!view?.legal;
  const deadlineLeft = view?.deadline ? Math.max(0, view.deadline - (now + offset)) : 0;

  const myHole = me_?.hole;
  const board = view?.board;
  const myHand = useMemo(() => {
    if (!myHole || myHole[0] === "??" || !board) return null;
    const cards = [...myHole, ...board];
    if (cards.length < 5) return myHole[0][0] === myHole[1][0] ? "Pocket pair" : null;
    return evaluate(cards).name;
  }, [myHole, board]);

  const winnerSeats = new Set((view?.phase === "complete" ? view.winners : []).map((w) => w.seat));

  return (
    <CurrencyCtx.Provider value={def.currency}>
      <div
        className={
          compact
            ? `panel p-3 transition-colors ${myTurn ? "!border-gold shadow-[0_0_0_1px_#ffb800,0_0_28px_rgba(255,184,0,.25)]" : ""}`
            : "p-3 sm:p-5 max-lg:pb-20 max-w-[1300px] mx-auto"
        }
      >
        <div className="flex flex-wrap items-center gap-3 mb-3">
          {compact ? (
            onClose && (
              <button className="btn btn-dark !py-1 !px-2.5 text-sm" onClick={onClose} title="Remove from this view">
                ✕
              </button>
            )
          ) : (
            <Link href="/" className="btn btn-dark !py-1.5 !px-3 text-sm">
              ← Lobby
            </Link>
          )}
          <div>
            {compact ? (
              <Link href={`/table/${def.id}`} className="font-display text-lg leading-none hover:text-gold" title="Open full table">
                {def.name} ↗
              </Link>
            ) : (
              <div className="font-display text-2xl leading-none">{def.name}</div>
            )}
            <div className="text-muted text-xs mt-1">
              NLHE ·{" "}
              {free ? (
                <>
                  <ChipsPair a={def.sb} b={def.bb} /> · Buy-in <ChipsPair a={def.minBuyin} b={def.maxBuyin} sep="–" /> ·{" "}
                </>
              ) : (
                <>
                  {fmtUsd(def.sb)}/{fmtUsd(def.bb)} · Buy-in {fmtUsd(def.minBuyin)}–{fmtUsd(def.maxBuyin)} ·{" "}
                </>
              )}
              {free ? "free chips, no cash value" : "0% rake"}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {!compact && (
              <Link href="/multi" className="btn btn-dark !py-1.5 !px-3 text-sm" title="Play several tables side by side">
                ⊞ Multi-table
              </Link>
            )}
            {me_ && me_.status === "sitout" && (
              <button className="btn btn-green !py-1.5 text-sm" onClick={() => sitout(false)}>
                I&apos;m back
              </button>
            )}
            {me_ && me_.status === "active" && (
              <button className="btn btn-dark !py-1.5 text-sm" onClick={() => sitout(true)}>
                Sit out
              </button>
            )}
            {me_ && (
              <button className="btn btn-red !py-1.5 text-sm" disabled={busy || me_.leaving} onClick={leaveTable}>
                {me_.leaving ? (
                  "Leaving after hand…"
                ) : free ? (
                  <>
                    Leave with <Money v={me_.stack} />
                  </>
                ) : (
                  `Cash out ${fmtUsd(me_.stack)}`
                )}
              </button>
            )}
          </div>
        </div>

        <div className={compact ? "" : "grid xl:grid-cols-[1fr_280px] gap-4"}>
          <div>
            {/* table */}
            <div
              className={`relative aspect-[4/3] sm:aspect-[2.1/1] ${compact ? "max-h-[340px] mx-12 sm:mx-16 mt-12 mb-16" : "max-h-[540px] mx-10 sm:mx-auto mt-14 mb-20"}`}
            >
              <div className="felt absolute inset-[9%_9%] rounded-[999px]" />
              <div className="absolute inset-[9%_9%] rounded-[999px] flex flex-col items-center justify-center gap-2">
                <div className="font-display text-white/10 text-3xl sm:text-5xl tracking-widest select-none absolute">RANKEDBET</div>
                {view && view.pot > 0 && (
                  <div className="relative bg-black/40 rounded-full px-4 py-1 font-display text-gold text-lg pop">
                    Pot <Money v={view.pot} />
                  </div>
                )}
                <div className="relative flex gap-1.5 sm:gap-2 min-h-[66px]">
                  {view?.board.map((c, i) => (
                    <PlayingCard key={`${view.handNo}-${i}`} card={c} size={compact ? "sm" : "md"} />
                  ))}
                </div>
                {view?.phase === "complete" && view.winners.length > 0 && (
                  <div className="relative bg-black/50 rounded-xl px-4 py-1.5 text-center pop">
                    {view.winners.map((w) => (
                      <div key={w.seat} className="font-display text-win">
                        {w.username} wins <Money v={w.amount} />
                        {w.hand && <span className="text-white/80 font-sans text-sm"> · {w.hand}</span>}
                      </div>
                    ))}
                  </div>
                )}
                {view?.phase === "waiting" && (
                  <div className="relative text-white/70 text-sm font-semibold">
                    {view.seats.filter((s) => s && s.status === "active").length < 2 ? "Waiting for players…" : "Next hand starting…"}
                  </div>
                )}
              </div>

              {/* seats */}
              {Array.from({ length: n }).map((_, k) => {
                const i = (rot + k) % n;
                const p = pos[k];
                const s = view?.seats[i];
                const isTurn = view?.toAct === i;
                const betPos = { x: p.x + (50 - p.x) * 0.36, y: p.y + (50 - p.y) * 0.42 };
                return (
                  <div key={i}>
                    <div
                      className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 ${compact ? "scale-[.78] max-sm:scale-[.7]" : "max-sm:scale-[.7]"}`}
                      style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    >
                      {s ? (
                        <SeatBox
                          s={s}
                          isTurn={isTurn}
                          isMe={i === mySeat}
                          isWinner={winnerSeats.has(i)}
                          dealer={view?.button === i && view.phase !== "waiting"}
                          timerPct={isTurn ? deadlineLeft / 20000 : 0}
                        />
                      ) : mySeat < 0 ? (
                        <button
                          className="w-[92px] h-[60px] rounded-2xl border-2 border-dashed border-white/20 bg-black/30 text-white/70 font-display hover:border-gold hover:text-gold transition"
                          onClick={() => (authenticated ? (me?.username ? setBuyinSeat(i) : null) : login())}
                        >
                          SIT
                        </button>
                      ) : (
                        <div className="w-[70px] h-[44px] rounded-2xl border border-white/10 bg-black/20" />
                      )}
                    </div>
                    {s && s.bet > 0 && (
                      <div className="absolute -translate-x-1/2 -translate-y-1/2 z-[5] pop" style={{ left: `${betPos.x}%`, top: `${betPos.y}%` }}>
                        <div className="flex items-center gap-1 bg-black/55 rounded-full pl-1 pr-2.5 py-0.5">
                          {free ? <ChipIcon className="text-base" /> : <span className="w-4 h-4 rounded-full bg-gold border-2 border-dashed border-white/70" />}
                          <span className="font-display text-sm text-white">{free ? fmtChips(s.bet) : fmtUsd(s.bet)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* action bar */}
            <div className="mt-6">
              {myTurn && view?.legal ? (
                <ActionBar
                  key={`${view.handNo}-${view.phase}-${view.currentBet}`}
                  legal={view.legal}
                  bb={def.bb}
                  busy={busy}
                  onAct={doAction}
                  secondsLeft={Math.ceil(deadlineLeft / 1000)}
                  hand={myHand}
                  compact={compact}
                />
              ) : (
                <div className={`panel flex flex-wrap items-center gap-3 ${compact ? "px-4 py-3 min-h-[60px] text-sm" : "px-5 py-4 min-h-[76px]"}`}>
                  {me_ ? (
                    <>
                      <div className="text-muted">
                        {me_.status === "sitout"
                          ? "You're sitting out. Click “I'm back” to be dealt in."
                          : me_.inHand && !me_.folded
                            ? "Waiting for your turn…"
                            : "Waiting for the next hand…"}
                      </div>
                      {myHand && <div className="ml-auto font-display text-gold">{myHand}</div>}
                    </>
                  ) : authenticated ? (
                    free ? (
                      <div className="text-muted">
                        Pick an open <b className="text-white">SIT</b> spot to buy in. You have{" "}
                        <b className="text-white">
                          <Chips v={me?.playChips ?? 0} />
                        </b>{" "}
                        free chips. <ClaimLink onResult={(msg, kind) => setToast({ msg, kind })} />
                      </div>
                    ) : (
                      <div className="text-muted">
                        Pick an open <b className="text-white">SIT</b> spot to buy in. You have{" "}
                        <b className="text-white">{info ? fmtUsd(spendableOf(info)) : "…"}</b> USDC in your wallet.{" "}
                        <DepositLink className="text-gold hover:underline">Deposit →</DepositLink>
                      </div>
                    )
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-muted">You&apos;re spectating.</span>
                      <button className="btn btn-violet !py-1.5 text-sm" onClick={login}>
                        Sign in to play
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* side panel */}
          <div className={compact ? "hidden" : "space-y-4"}>
            <div className="panel p-4">
              <div className="font-display text-lg mb-2">Hand log</div>
              <div className="space-y-1 text-[13px] text-[#b9bcd3] max-h-[260px] overflow-y-auto no-scrollbar">
                {view?.log
                  .slice()
                  .reverse()
                  .map((l, i) => (
                    <div key={i} className={i === 0 ? "text-white" : ""}>
                      {l}
                    </div>
                  ))}
                {!view?.log.length && <div className="text-muted">Nothing yet.</div>}
              </div>
            </div>
            <div className="panel p-4 text-[12px] text-muted space-y-2">
              <div className="font-display text-lg text-white">Provably fair</div>
              {view?.seedHash && (
                <div>
                  Hand #{view.handNo} commitment:
                  <div className="font-mono break-all text-[#b9bcd3]">{view.seedHash}</div>
                </div>
              )}
              {view?.lastHand && (
                <div>
                  Hand #{view.lastHand.handNo} seed revealed:
                  <div className="font-mono break-all text-[#b9bcd3]">{view.lastHand.seed}</div>
                </div>
              )}
              <Link href={`/fairness?table=${def.id}`} className="text-gold hover:underline">
                Verify hands →
              </Link>
            </div>
          </div>
        </div>

        <BuyInModal
          open={buyinSeat !== null}
          def={def}
          balance={free ? (me?.playChips ?? 0) : spendableOf(info)}
          busy={busy}
          onClose={() => !busy && setBuyinSeat(null)}
          onConfirm={(amt) => buyinSeat !== null && buyIn(buyinSeat, amt)}
        />
        <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
      </div>
    </CurrencyCtx.Provider>
  );
}

/** Inline "Claim 1,000 free chips →" link, or when it's next available. */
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
      {busy ? "Claiming…" : "Claim today's free chips →"}
    </button>
  );
}

function SeatBox({
  s,
  isTurn,
  isMe,
  isWinner,
  dealer,
  timerPct,
}: {
  s: NonNullable<TableView["seats"][number]>;
  isTurn: boolean;
  isMe: boolean;
  isWinner: boolean;
  dealer: boolean;
  timerPct: number;
}) {
  const faded = s.folded || s.status !== "active";
  return (
    <div className={`relative flex flex-col items-center ${faded && !isWinner ? "opacity-55" : ""}`}>
      {/* cards */}
      <div className="flex -space-x-3 mb-[-14px] z-0 h-[52px] items-end">
        {s.hole && !s.folded && s.hole.map((c, j) => <PlayingCard key={j} card={c} size="sm" className={j === 1 ? "rotate-6" : "-rotate-6"} />)}
        {s.status === "reserved" && <div className="text-[10px] text-white/70 bg-black/50 rounded px-1.5 py-0.5 mb-4">buying in…</div>}
      </div>
      <div
        className={`relative z-10 min-w-[118px] rounded-2xl px-3 py-1.5 border-2 text-center bg-[#12131d] ${
          isWinner ? "border-win shadow-[0_0_24px_rgba(34,197,94,.6)]" : isTurn ? "border-gold turn-ring" : isMe ? "border-violet/70" : "border-[#2c2f45]"
        }`}
      >
        <div className="flex items-center justify-center gap-1.5">
          <span className="text-lg leading-none">{s.avatar}</span>
          <span className="font-semibold text-[13px] truncate max-w-[84px]">{s.username}</span>
        </div>
        <div className="flex items-center justify-center gap-1.5 mt-0.5">
          <RankTag level={s.level} size="xs" />
          <span className="font-display text-gold text-[15px]">{s.allIn ? "ALL-IN" : <Money v={s.stack} />}</span>
        </div>
        {isTurn && (
          <div className="absolute left-2 right-2 -bottom-[5px] h-[4px] rounded-full bg-black/60 overflow-hidden">
            <div className="h-full bg-gold transition-[width] duration-200" style={{ width: `${Math.min(100, timerPct * 100)}%` }} />
          </div>
        )}
        {dealer && (
          <span className="absolute -right-3 -top-2 w-6 h-6 rounded-full bg-white text-black font-display text-xs flex items-center justify-center shadow">
            D
          </span>
        )}
      </div>
      {(s.lastAction || s.status !== "active") && (
        <div className="mt-1 text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-black/60 text-white/85">
          {s.status === "sitout"
            ? s.sitoutReason === "disconnect"
              ? "away"
              : "sitting out"
            : s.status === "reserved"
              ? ""
              : s.leaving
                ? "leaving"
                : s.lastAction}
        </div>
      )}
    </div>
  );
}

function ActionBar({
  legal,
  bb,
  busy,
  onAct,
  secondsLeft,
  hand,
  compact = false,
}: {
  legal: NonNullable<TableView["legal"]>;
  bb: number;
  busy: boolean;
  onAct: (a: string, amt?: number) => void;
  secondsLeft: number;
  hand: string | null;
  compact?: boolean;
}) {
  const big = compact ? "text-base !py-2" : "text-xl !py-3";
  const chips = useContext(CurrencyCtx) === "chips";
  const unit = chips ? CHIP : 1;
  const [amt, setAmt] = useState(legal.minRaiseTo);
  // whole chips at free tables; all-in is always exact
  const clamp = (v: number) => {
    const r = Math.round(v / unit) * unit;
    return v >= legal.maxRaiseTo ? legal.maxRaiseTo : Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, r));
  };
  const potAfterCall = legal.pot + legal.toCall;
  const raiseTo = (frac: number) => clamp(legal.currentBet + potAfterCall * frac);
  const presets: [string, number][] = [
    ["Min", legal.minRaiseTo],
    ["½ Pot", raiseTo(0.5)],
    ["¾ Pot", raiseTo(0.75)],
    ["Pot", raiseTo(1)],
    ["Max", legal.maxRaiseTo],
  ];
  const isAllIn = amt >= legal.maxRaiseTo;
  return (
    <div className={`panel ${compact ? "p-3" : "p-4"}`}>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="font-display text-gold">YOUR TURN</span>
        <span className={`text-sm font-semibold ${secondsLeft <= 5 ? "text-red-400" : "text-muted"}`}>{secondsLeft}s</span>
        {hand && <span className="text-sm text-white/80 ml-2">· {hand}</span>}
        {legal.canRaise && (
          <div className="ml-auto flex flex-wrap gap-1.5">
            {presets.map(([l, v]) => (
              <button key={l} className="chip-btn" onClick={() => setAmt(v)}>
                {l}
              </button>
            ))}
            <button className="chip-btn" onClick={() => setAmt(clamp(amt + bb))}>
              +BB
            </button>
          </div>
        )}
      </div>
      {legal.canRaise && (
        <div className="flex items-center gap-3 mb-3">
          <input
            type="range"
            min={legal.minRaiseTo}
            max={legal.maxRaiseTo}
            step={chips ? CHIP : Math.max(1, Math.floor(bb / 2))}
            value={amt}
            onChange={(e) => setAmt(clamp(Number(e.target.value)))}
            className="flex-1 accent-violet-500"
          />
          <div className="relative w-32">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">{chips ? <ChipIcon /> : "$"}</span>
            <input
              className="input !py-2 !pl-7 font-display text-right"
              value={(amt / 1e6).toFixed(chips ? 0 : 2)}
              onChange={(e) => {
                const v = Math.round(Number(e.target.value) * 1e6);
                if (Number.isFinite(v)) setAmt(v);
              }}
              onBlur={() => setAmt(clamp(amt))}
            />
          </div>
        </div>
      )}
      <div className="grid grid-cols-3 gap-3">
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
          <button className={`btn btn-violet ${big}`} disabled={busy} onClick={() => onAct(isAllIn ? "allin" : "raise", clamp(amt))}>
            {isAllIn ? "ALL-IN" : legal.canCheck ? "BET" : "RAISE"} <Money v={clamp(amt)} />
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
            <Money v={balance} />
            {free ? "" : " USDC"}
          </span>
        </div>
        {enough ? (
          <>
            <div className="text-center font-display text-5xl text-gold">
              <Money v={v} />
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
                Min <Money v={def.minBuyin} />
              </span>
              <span>
                Max <Money v={max} />
              </span>
            </div>
            {free ? (
              <p className="text-xs text-muted">
                Free chips come off your chip balance and go back to it when you leave. They have no cash value and can&apos;t be withdrawn.
              </p>
            ) : (
              <p className="text-xs text-muted">
                Your USDC moves from your wallet into the table escrow. When you leave, your whole stack is sent straight back to your wallet. Network fees are
                paid by the house.
              </p>
            )}
            <button className="btn btn-green w-full text-xl" disabled={busy} onClick={() => onConfirm(v)}>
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

/** Opens the Glide deposit modal (any token / card → USDC in the player's wallet). */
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
