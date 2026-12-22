"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useApp } from "./Providers";
import { FourColorCtx, Modal } from "./ui";

export type Settings = {
  /** show stacks, bets and pots in money ($ / chips) or in big blinds */
  units: "money" | "bb";
  /** four-colour deck: clubs green, diamonds blue */
  fourColor: boolean;
  /** show the name of your current hand ("Two Pair, Kings & Sevens") */
  handStrength: boolean;
  /** play a sound when it's your turn */
  turnSound: boolean;
  /** dealing and card-flip animations */
  animations: boolean;
  /** ask before going all-in */
  confirmAllIn: boolean;
  /** multi-table: jump to the table that needs you */
  autoSwitch: boolean;
  /** raise presets as fractions of the pot */
  presets: "standard" | "small" | "large";
};

export const DEFAULT_SETTINGS: Settings = {
  units: "money",
  fourColor: false,
  handStrength: true,
  turnSound: true,
  animations: true,
  confirmAllIn: false,
  autoSwitch: true,
  presets: "standard",
};

export const PRESETS: Record<Settings["presets"], [string, number][]> = {
  small: [
    ["⅓", 1 / 3],
    ["½", 0.5],
    ["⅔", 2 / 3],
    ["Pot", 1],
  ],
  standard: [
    ["½", 0.5],
    ["¾", 0.75],
    ["Pot", 1],
  ],
  large: [
    ["¾", 0.75],
    ["Pot", 1],
    ["1.5×", 1.5],
    ["2×", 2],
  ],
};

const KEY = "rb:settings";
type Ctx = { settings: Settings; set: <K extends keyof Settings>(k: K, v: Settings[K]) => void; open: () => void };
const SettingsCtx = createContext<Ctx>({ settings: DEFAULT_SETTINGS, set: () => {}, open: () => {} });
export const useSettings = () => useContext(SettingsCtx);

/** Poker preferences, kept in this browser. Also renders the settings window. */
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [showing, setShowing] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<Settings> & { v?: number };
        // v2: the four-colour deck goes back to standard for everyone once (it was easy to switch on by accident)
        if ((saved.v ?? 1) < 2) {
          delete saved.fourColor;
          saved.v = 2;
          localStorage.setItem(KEY, JSON.stringify(saved));
        }
        setSettings({ ...DEFAULT_SETTINGS, ...saved });
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const set = useCallback(<K extends keyof Settings>(k: K, v: Settings[K]) => {
    setSettings((s) => {
      const next = { ...s, [k]: v };
      localStorage.setItem(KEY, JSON.stringify({ ...next, v: 2 }));
      return next;
    });
  }, []);
  const open = useCallback(() => setShowing(true), []);

  return (
    <SettingsCtx.Provider value={{ settings, set, open }}>
      <FourColorCtx.Provider value={settings.fourColor}>{children}</FourColorCtx.Provider>
      <Modal open={showing} onClose={() => setShowing(false)} title="Settings">
        <SettingsBody settings={settings} set={set} />
        <button className="btn btn-dark w-full mt-4" onClick={() => setShowing(false)}>
          Done
        </button>
      </Modal>
    </SettingsCtx.Provider>
  );
}

function SettingsBody({ settings: s, set }: { settings: Settings; set: Ctx["set"] }) {
  return (
    <div className="space-y-4 max-h-[65vh] overflow-y-auto no-scrollbar -mx-1 px-1">
      <Section title="Table">
        <Choice
          label="Show amounts in"
          value={s.units}
          options={[
            ["money", "$ / chips"],
            ["bb", "Big blinds"],
          ]}
          onChange={(v) => set("units", v)}
        />
        <Choice
          label="Raise buttons"
          value={s.presets}
          options={[
            ["small", "⅓ ½ ⅔ Pot"],
            ["standard", "½ ¾ Pot"],
            ["large", "¾ Pot 1.5× 2×"],
          ]}
          onChange={(v) => set("presets", v)}
        />
        <Toggle label="Four-colour deck" hint="Clubs green, diamonds blue" on={s.fourColor} onChange={(v) => set("fourColor", v)} />
        <Toggle
          label="Show my hand strength"
          hint="“Two Pair, Kings & Sevens” next to your cards"
          on={s.handStrength}
          onChange={(v) => set("handStrength", v)}
        />
        <Toggle label="Confirm all-in" hint="Ask before you shove" on={s.confirmAllIn} onChange={(v) => set("confirmAllIn", v)} />
      </Section>
      <Section title="Sound & motion">
        <Toggle label="Sound on my turn" on={s.turnSound} onChange={(v) => set("turnSound", v)} />
        <Toggle label="Dealing animations" hint="Cards fly in and flip over" on={s.animations} onChange={(v) => set("animations", v)} />
      </Section>
      <Section title="Multi-table">
        <Toggle
          label="Jump to the table that needs me"
          hint="In single-table view, switch tables when it's your turn elsewhere"
          on={s.autoSwitch}
          onChange={(v) => set("autoSwitch", v)}
        />
      </Section>
      <PrivacySection />
      <p className="text-xs text-muted">Table, sound and multi-table settings are saved in this browser.</p>
    </div>
  );
}

/** Saved to the account, so it applies on every device. Only shown when signed in. */
function PrivacySection() {
  const { me, api, setMe } = useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!me?.username) return null;
  const change = async (hideBalance: boolean) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      setMe((await api<{ me: typeof me }>("/api/me", { method: "PATCH", json: { hideBalance } })).me);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Section title="Privacy">
      <Toggle label="Hide my USDC balance" hint="Stay off the USDC Balance leaderboard" on={me.hideBalance} onChange={(v) => void change(v)} />
      {error && <div className="px-3 py-2 text-xs text-red-400">Couldn&apos;t save: {error}</div>}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wide text-muted mb-1.5">{title}</div>
      <div className="rounded-xl border border-line divide-y divide-line bg-panel2/50">{children}</div>
    </div>
  );
}

function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <span className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${on ? "bg-win" : "bg-[#2c2f45]"}`}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-[left] ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="px-3 py-2.5">
      <div className="text-sm font-semibold mb-1.5">{label}</div>
      <div className="flex gap-1 rounded-xl bg-black/30 border border-line p-1">
        {options.map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => onChange(k)}
            className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-semibold ${value === k ? "bg-gold text-[#2a1a00]" : "text-muted hover:text-white"}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
