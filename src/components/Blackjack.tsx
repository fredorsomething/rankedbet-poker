"use client";

import { useState } from "react";
import { CHIP, fmtChips } from "@/lib/config";
import { MAX_BET, MIN_BET, total, type BjAction, type BjHand, type BjResult, type BjView } from "@/lib/house/blackjack";
import type { HouseRound } from "@/lib/house/rounds";
import { useApp } from "./Providers";
import { Chips, FreeClaim } from "./FreeChips";
import { GameTabs } from "./GameTabs";
import { BetBox, HouseNote, RecentRounds, sleep, useHouse } from "./house";
import { PlayingCard, Toast } from "./ui";

type Reply = { chips: number; round: HouseRound | null; active: { id: string; bet: number; blackjack: BjView } | null };

const RESULT: Record<BjResult, { label: string; cls: string }> = {
  blackjack: { label: "Blackjack!", cls: "bg-gold text-[#241700]" },
  win: { label: "Win", cls: "bg-win text-[#03200e]" },
  push: { label: "Push", cls: "bg-[#c9cbe0] text-[#13141f]" },
  lose: { label: "Lose", cls: "bg-[#3a3f58] text-white" },
  bust: { label: "Bust", cls: "bg-lose text-white" },
};
const BTN: Record<BjAction, { label: string; cls: string }> = {
  hit: { label: "Hit", cls: "btn-green" },
  stand: { label: "Stand", cls: "btn-red" },
  double: { label: "Double", cls: "btn-gold" },
  split: { label: "Split", cls: "btn-violet" },
};

export default function Blackjack() {
  const { me, api, login, ready, refreshMe } = useApp();
  const house = useHouse("blackjack");
  const [table, setTable] = useState<BjView | null>(null); // what's on the felt once something has been played here
  const [handId, setHandId] = useState<string | null>(null);
  const [won, setWon] = useState<number | null>(null);
  const [bet, setBet] = useState(50 * CHIP);
  const [chips, setChips] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);

  // a hand left unfinished comes back exactly as it was
  const view = table ?? house.state?.active?.blackjack ?? null;
  const id = handId ?? house.state?.active?.id ?? null;
  const balance = chips ?? me?.playChips ?? 0;
  const live = !!view && !view.over;
  const max = Math.min(MAX_BET, Math.floor(balance / CHIP) * CHIP);

  /** Put a reply on the felt. A finished hand turns the dealer's cards one at a time. */
  async function show(r: Reply) {
    if (r.active) {
      setTable(r.active.blackjack);
      setHandId(r.active.id);
      setChips(r.chips);
      return;
    }
    const end = r.round!.blackjack!;
    const hidden = { ...end, over: false, actions: [], hands: end.hands.map((h) => ({ ...h, result: null })) };
    setChips(r.chips - r.round!.payout);
    setTable({ ...hidden, dealer: [end.dealer[0], "??"] });
    for (let n = 2; n <= end.dealer.length; n++) {
      await sleep(550);
      setTable({ ...hidden, dealer: end.dealer.slice(0, n) });
    }
    await sleep(350);
    setTable(end);
    setHandId(null);
    setWon(r.round!.payout);
    setChips(r.chips);
    house.add(r.round!);
    await refreshMe();
    setChips(null);
  }

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
      // pick up whatever the server really has
      setTable(null);
      setHandId(null);
      setChips(null);
      await Promise.all([house.load(), refreshMe()]);
    } finally {
      setBusy(false);
    }
  }
  const deal = () => {
    if (!me) return login();
    if (bet < MIN_BET || bet > max) {
      setToast({ msg: max < MIN_BET ? "You need more free chips" : `Bets are ${fmtChips(MIN_BET)} to ${fmtChips(max)} chips`, kind: "error" });
      return;
    }
    void run(async () => {
      setWon(null);
      const r = await house.start<Reply & { hash: string }>("/api/house/blackjack", { action: "deal", bet });
      house.remember((r.active?.id ?? r.round?.id)!, r.sent);
      await show(r);
    });
  };
  const play = (action: BjAction) => run(async () => show(await api<Reply>("/api/house/blackjack", { method: "POST", json: { action, id, step: view!.pos } })));

  const dealer = view?.dealer ?? [];
  const dealerTotal = total(dealer);
  const staked = view ? view.hands.reduce((a, h) => a + h.bet, 0) : 0;
  const cost = view && live ? (view.hands[view.turn]?.bet ?? 0) : 0;

  return (
    <div className="p-3 sm:p-6 max-w-[920px] mx-auto">
      <GameTabs />
      <FreeClaim
        chips={balance}
        onResult={(msg, kind) => {
          setToast({ msg, kind });
          if (kind === "ok") setChips(null); // the account was just reloaded, so show its new balance
        }}
      />
      <div className="panel overflow-hidden">
        <div className="bj-felt relative flex flex-col items-center justify-between gap-6 px-3 py-6 min-h-[400px] sm:min-h-[440px]">
          <div className="flex flex-col items-center gap-2 min-h-[118px]">
            <Label name="Dealer" n={dealer.length ? dealerTotal.n : null} />
            <Cards cards={dealer} />
          </div>
          <div className="text-center text-white/55 text-[13px] font-semibold tracking-wide pointer-events-none">
            {view?.over && won !== null ? (
              <span className="pop inline-flex items-center gap-2 text-lg text-white">
                {won > staked ? "You win" : won === staked ? "Bet returned" : won > 0 ? "Paid back" : "Dealer wins"}
                {won > 0 && <Chips v={won > staked ? won - staked : won} sign={won > staked} className="text-gold" />}
              </span>
            ) : (
              <>
                Blackjack pays 3 to 2
                <br />
                Dealer stands on 17
              </>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-4 min-h-[118px]">
            {view ? (
              view.hands.map((h, i) => <Hand key={i} h={h} name={view.hands.length > 1 ? `Hand ${i + 1}` : "You"} on={live && !busy && i === view.turn} />)
            ) : (
              <Label name={me ? "Place your bet" : "Sign in to play"} n={null} />
            )}
          </div>
        </div>
        <div className="p-3 sm:p-4 border-t border-line">
          {live ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(["hit", "stand", "double", "split"] as const).map((a) => (
                <button
                  key={a}
                  className={`btn ${BTN[a].cls} h-12 text-base`}
                  disabled={busy || !view.actions.includes(a) || ((a === "double" || a === "split") && balance < cost)}
                  onClick={() => play(a)}
                >
                  {BTN[a].label}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid sm:grid-cols-[1fr_200px] gap-2">
              <BetBox bet={bet} setBet={setBet} min={MIN_BET} max={me ? max : MAX_BET} disabled={busy} />
              <button className="btn btn-green h-11 text-base" disabled={!ready || busy || (!!me && !house.state)} onClick={deal}>
                {!me ? "Sign in" : busy ? "Dealing…" : view?.over ? "Deal again" : "Deal"}
              </button>
            </div>
          )}
          {house.error && <div className="text-sm text-red-400 mt-2">{house.error}</div>}
        </div>
      </div>
      <HouseNote hash={house.state?.hash}>Six decks, shuffled every hand. With good play the house keeps about 0.5%.</HouseNote>
      <RecentRounds rounds={house.state?.recent ?? []} sentFor={house.sentFor} />
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

function Label({ name, n, soft }: { name: string; n: number | null; soft?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-sm font-semibold text-white">
      {name}
      {n !== null && (
        <span className="rounded-md bg-black/45 px-2 py-0.5 tabular-nums">
          {soft && n < 21 ? `${n - 10}/` : ""}
          {n}
        </span>
      )}
    </div>
  );
}

function Cards({ cards }: { cards: string[] }) {
  return (
    <div className="flex">
      {cards.map((c, i) => (
        // a card that turns over gets a new key, so it animates again
        <div key={`${i}${c}`} className={`deal ${i ? (cards.length > 4 ? "-ml-7" : "-ml-4") : ""}`}>
          <PlayingCard card={c} size="lg" />
        </div>
      ))}
    </div>
  );
}

function Hand({ h, name, on }: { h: BjHand; name: string; on: boolean }) {
  const t = total(h.cards);
  return (
    <div className={`relative flex flex-col items-center gap-2 rounded-xl p-2 -m-2 ${on ? "bg-white/10 ring-2 ring-gold" : ""}`}>
      <Cards cards={h.cards} />
      <Label name={name} n={t.n} soft={t.soft && !h.done} />
      <Chips v={h.bet} className="text-[13px] font-semibold text-gold" />
      {h.result && (
        <span className={`pop absolute top-1/3 rounded-lg px-3 py-1 text-sm font-bold shadow-lg ${RESULT[h.result].cls}`}>{RESULT[h.result].label}</span>
      )}
    </div>
  );
}
