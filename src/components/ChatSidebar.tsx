"use client";

import { useEffect, useRef, useState } from "react";
import { fmtUsd } from "@/lib/config";
import { useApp } from "./Providers";
import { TipModal, useSocial } from "./Social";
import { PlayerName, Toast, usePoll } from "./ui";
import { IconCoin, IconSend, IconStarFilled } from "@tabler/icons-react";
import { Avatar } from "./icons";

type Msg = {
  id: number;
  body: string;
  at: string;
  username: string;
  avatar: string;
  level: number;
  badges: string[];
  owner: boolean;
  kind?: "user" | "tip" | "rep";
  meta?: { to?: string; amount?: number; rep?: number } | null;
};

const HELP = "Commands: /tip name amount · /rep name";

export default function ChatSidebar() {
  const { me, api, login, authenticated } = useApp();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [online, setOnline] = useState<number | null>(null);
  const lastId = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const { rep } = useSocial();
  const [tipTo, setTipTo] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);
  const [tipAmount, setTipAmount] = useState<string | undefined>(undefined);

  usePoll(
    async () => {
      const r = await api<{ messages: Msg[] }>(`/api/chat${lastId.current ? `?after=${lastId.current}` : ""}`);
      if (r.messages.length) {
        lastId.current = r.messages[r.messages.length - 1].id;
        setMsgs((m) => [...m, ...r.messages].slice(-150));
      }
    },
    2500,
    [authenticated],
  );

  usePoll(async () => {
    const r = await fetch("/api/lobby").then((x) => x.json());
    if (typeof r.online === "number") setOnline(r.online);
  }, 20_000);

  useEffect(() => {
    if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [msgs]);

  async function pullLatest() {
    const r = await api<{ messages: Msg[] }>(`/api/chat?after=${lastId.current}`);
    if (r.messages.length) {
      lastId.current = r.messages[r.messages.length - 1].id;
      setMsgs((m) => [...m, ...r.messages].slice(-150));
    }
  }

  async function giveRep(name: string) {
    try {
      const r = await rep(name);
      setToast({ msg: `+1 rep to ${r.to}`, kind: "ok" });
      await pullLatest();
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    // chat commands
    const m = t.match(/^\/(tip|rep)(?:\s+@?(\S+))?(?:\s+\$?([\d.]+))?/i);
    if (t.startsWith("/")) {
      if (!m || !m[2]) {
        setErr(HELP);
        return;
      }
      setErr(null);
      setText("");
      if (m[1].toLowerCase() === "rep") return void giveRep(m[2]);
      setTipTo(m[2]);
      if (m[3]) setTipAmount(m[3]);
      return;
    }
    try {
      await api("/api/chat", { method: "POST", json: { body: t } });
      setText("");
      setErr(null);
      await pullLatest();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col w-full h-full">
      <div className="flex items-center justify-between px-4 h-14 border-b border-line">
        <div className="flex items-center gap-2 font-display text-lg">
          <span className="w-2.5 h-2.5 rounded-full bg-win shadow-[0_0_10px_#22c55e]" />
          Online {online !== null && <span className="text-muted">({online})</span>}
        </div>
        <span className="text-xs text-muted font-semibold max-lg:hidden">GLOBAL CHAT</span>
      </div>
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 overflow-y-auto no-scrollbar px-3 py-3 space-y-3"
      >
        {msgs.length === 0 && <div className="text-muted text-sm text-center mt-10">No messages yet. Say gm</div>}
        {msgs.map((m) =>
          m.kind === "tip" || m.kind === "rep" ? (
            <div
              key={m.id}
              className={`rounded-xl border px-3 py-2 text-[13.5px] leading-snug ${
                m.kind === "tip" ? "border-gold/40 bg-gold/10 text-gold" : "border-violet/40 bg-violet/10 text-[#c4b5fd]"
              }`}
            >
              <span className="mr-1 inline-flex align-[-3px]">
                {m.kind === "tip" ? <IconCoin size={15} className="text-gold" /> : <IconStarFilled size={14} className="text-[#c4b5fd]" />}
              </span>
              <b className="text-white">{m.username}</b> {m.kind === "tip" ? "tipped" : "gave +1 rep to"} <b className="text-white">{m.meta?.to}</b>
              {m.kind === "tip" ? (
                <b className="ml-1">{fmtUsd(m.meta?.amount ?? 0)}</b>
              ) : (
                m.meta?.rep !== undefined && <span className="opacity-80"> ({m.meta.rep} rep)</span>
              )}
            </div>
          ) : (
            <div key={m.id} className="group relative flex gap-2.5">
              <div className="w-9 h-9 shrink-0 rounded-xl bg-panel2 border border-line flex items-center justify-center">
                <Avatar a={m.avatar} size={20} />
              </div>
              <div className="min-w-0">
                <PlayerName username={m.username} level={m.level} owner={m.owner} badges={m.badges} className="text-[13px]" />
                <div className="text-[14px] text-[#b9bcd3] break-words leading-snug">{m.body}</div>
              </div>
              {me?.username && m.username !== me.username && (
                <div className="absolute right-0 -top-1 hidden group-hover:flex gap-1">
                  <button
                    type="button"
                    title={`Tip ${m.username}`}
                    onClick={() => {
                      setTipAmount(undefined);
                      setTipTo(m.username);
                    }}
                    className="w-7 h-7 rounded-lg bg-panel2 border border-line hover:border-gold grid place-items-center text-gold"
                  >
                    <IconCoin size={15} />
                  </button>
                  <button
                    type="button"
                    title={`Give ${m.username} +1 rep`}
                    onClick={() => giveRep(m.username)}
                    className="w-7 h-7 rounded-lg bg-panel2 border border-line hover:border-violet grid place-items-center text-[#c4b5fd]"
                  >
                    <IconStarFilled size={14} />
                  </button>
                </div>
              )}
            </div>
          ),
        )}
      </div>
      <div className="p-3 border-t border-line">
        {me?.username ? (
          <form onSubmit={send} className="flex gap-2">
            <input
              className="input !py-2.5 text-sm"
              placeholder="Say something, or /tip name 5"
              maxLength={200}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="btn btn-gold !px-3.5" aria-label="Send">
              <IconSend size={18} />
            </button>
          </form>
        ) : (
          <button
            onClick={() => (authenticated ? null : login())}
            className="w-full text-center text-muted font-display py-2.5 rounded-xl bg-panel2 border border-line"
          >
            {authenticated ? "Pick a username to chat" : "Sign in to chat"}
          </button>
        )}
        {err && <div className="text-red-400 text-xs mt-1.5">{err}</div>}
      </div>
      <TipModal
        key={`${tipTo}-${tipAmount}`}
        to={tipTo}
        initialAmount={tipAmount}
        onClose={() => setTipTo(null)}
        onDone={(msg, kind) => {
          setToast({ msg, kind });
          if (kind === "ok") void pullLatest();
        }}
      />
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}
