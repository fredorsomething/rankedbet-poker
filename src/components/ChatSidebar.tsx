"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "./Providers";
import { PlayerName, usePoll } from "./ui";

type Msg = { id: number; body: string; at: string; username: string; avatar: string; level: number; badges: string[]; owner: boolean };

export default function ChatSidebar() {
  const { me, api, login, authenticated } = useApp();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [online, setOnline] = useState<number | null>(null);
  const lastId = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  usePoll(async () => {
    const r = await api<{ messages: Msg[] }>(`/api/chat${lastId.current ? `?after=${lastId.current}` : ""}`);
    if (r.messages.length) {
      lastId.current = r.messages[r.messages.length - 1].id;
      setMsgs((m) => [...m, ...r.messages].slice(-150));
    }
  }, 2500, [authenticated]);

  usePoll(async () => {
    const r = await fetch("/api/lobby").then((x) => x.json());
    if (typeof r.online === "number") setOnline(r.online);
  }, 20_000);

  useEffect(() => {
    if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [msgs]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await api("/api/chat", { method: "POST", json: { body: text } });
      setText("");
      setErr(null);
      const r = await api<{ messages: Msg[] }>(`/api/chat?after=${lastId.current}`);
      if (r.messages.length) {
        lastId.current = r.messages[r.messages.length - 1].id;
        setMsgs((m) => [...m, ...r.messages].slice(-150));
      }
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
        {msgs.length === 0 && <div className="text-muted text-sm text-center mt-10">No messages yet. Say gm 👋</div>}
        {msgs.map((m) => (
          <div key={m.id} className="flex gap-2.5">
            <div className="w-9 h-9 shrink-0 rounded-xl bg-panel2 border border-line flex items-center justify-center text-lg">{m.avatar}</div>
            <div className="min-w-0">
              <PlayerName username={m.username} level={m.level} owner={m.owner} badges={m.badges} className="text-[13px]" />
              <div className="text-[14px] text-[#b9bcd3] break-words leading-snug">{m.body}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="p-3 border-t border-line">
        {me?.username ? (
          <form onSubmit={send} className="flex gap-2">
            <input className="input !py-2.5 text-sm" placeholder="Say something…" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn btn-gold !px-3.5" aria-label="Send">➤</button>
          </form>
        ) : (
          <button onClick={() => (authenticated ? null : login())} className="w-full text-center text-muted font-display py-2.5 rounded-xl bg-panel2 border border-line">
            {authenticated ? "Pick a username to chat" : "Sign in to chat"}
          </button>
        )}
        {err && <div className="text-red-400 text-xs mt-1.5">{err}</div>}
      </div>
    </div>
  );
}
