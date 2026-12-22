"use client";

import { useState } from "react";
import { AVATARS } from "@/lib/progression";
import { useApp } from "./Providers";
import { Modal } from "./ui";
import { Avatar } from "./icons";

export default function UsernameModal() {
  const { me, api, setMe } = useApp();
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const open = !!me && !me.username;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ me: typeof me }>("/api/me", { method: "PATCH", json: { username: name, avatar } });
      if (r.me) setMe(r.me);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Welcome to the table">
      <form onSubmit={save} className="space-y-4">
        <p className="text-muted text-sm">Pick a name and an avatar. Your name is permanent and shows in chat, at tables and on leaderboards.</p>
        <input className="input" placeholder="username" value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoFocus />
        <div className="grid grid-cols-8 gap-2">
          {AVATARS.map((a) => (
            <button
              type="button"
              key={a}
              onClick={() => setAvatar(a)}
              className={`h-11 rounded-xl border grid place-items-center ${avatar === a ? "border-gold bg-gold/15" : "border-line bg-panel2"}`}
            >
              <Avatar a={a} size={24} />
            </button>
          ))}
        </div>
        {err && <div className="text-red-400 text-sm">{err}</div>}
        <button className="btn btn-green w-full text-lg" disabled={busy || name.length < 3}>
          {busy ? "Saving…" : "Let's play"}
        </button>
      </form>
    </Modal>
  );
}
