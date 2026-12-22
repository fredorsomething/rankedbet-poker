/** XP, levels, Minecraft-style ranks and achievement badges. Shared by client + server. */

export function xpForLevel(level: number) {
  // total XP needed to *reach* `level` (level 1 = 0 XP)
  return 50 * (level - 1) * level;
}

export function levelFromXp(xp: number) {
  let lvl = 1;
  while (xpForLevel(lvl + 1) <= xp) lvl++;
  return lvl;
}

export function levelProgress(xp: number) {
  const level = levelFromXp(xp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, into: xp - base, needed: next - base, pct: (xp - base) / (next - base) };
}

export type Rank = { key: string; tag: string; color: string; glow: string; min: number };

export const RANKS: Rank[] = [
  { key: "newbie", tag: "NEWBIE", color: "#a1a1aa", glow: "rgba(161,161,170,.35)", min: 1 },
  { key: "grinder", tag: "GRINDER", color: "#4ade80", glow: "rgba(74,222,128,.35)", min: 5 },
  { key: "shark", tag: "SHARK", color: "#22d3ee", glow: "rgba(34,211,238,.35)", min: 10 },
  { key: "pro", tag: "PRO", color: "#60a5fa", glow: "rgba(96,165,250,.35)", min: 20 },
  { key: "elite", tag: "ELITE", color: "#c084fc", glow: "rgba(192,132,252,.4)", min: 30 },
  { key: "master", tag: "MASTER", color: "#facc15", glow: "rgba(250,204,21,.4)", min: 40 },
  { key: "legend", tag: "LEGEND", color: "#f87171", glow: "rgba(248,113,113,.45)", min: 50 },
];

export const OWNER_RANK: Rank = { key: "owner", tag: "OWNER", color: "#fb923c", glow: "rgba(251,146,60,.5)", min: 0 };

export function rankFor(level: number, isOwner = false): Rank {
  if (isOwner) return OWNER_RANK;
  let r = RANKS[0];
  for (const x of RANKS) if (level >= x.min) r = x;
  return r;
}

/** `icon` names an icon drawn by BadgeIcon. */
export type BadgeDef = { key: string; name: string; icon: string; desc: string; color: string };

export const BADGES: Record<string, BadgeDef> = {
  og: { key: "og", name: "OG", icon: "crown", desc: "One of the first 100 players", color: "#facc15" },
  first_blood: { key: "first_blood", name: "First Blood", icon: "droplet", desc: "Won your first hand", color: "#f87171" },
  high_roller: { key: "high_roller", name: "High Roller", icon: "diamond", desc: "Sat at the High Roller Suite", color: "#22d3ee" },
  whale: { key: "whale", name: "Whale", icon: "moneybag", desc: "Won a single pot of $100+", color: "#60a5fa" },
  quads: { key: "quads", name: "Quads", icon: "dice", desc: "Won with four of a kind", color: "#c084fc" },
  straight_flush: { key: "straight_flush", name: "Straight Flush", icon: "bolt", desc: "Won with a straight flush", color: "#facc15" },
  royal: { key: "royal", name: "Royal", icon: "sparkles", desc: "Won with a royal flush", color: "#fb923c" },
  streak7: { key: "streak7", name: "Dedicated", icon: "flame", desc: "7-day daily reward streak", color: "#fb923c" },
  grinder: { key: "grinder", name: "Iron Grinder", icon: "pick", desc: "Played 1,000 hands", color: "#a1a1aa" },
  centurion: { key: "centurion", name: "Centurion", icon: "shield", desc: "Won 100 hands", color: "#4ade80" },
  chatterbox: { key: "chatterbox", name: "Chatterbox", icon: "message", desc: "Sent 100 chat messages", color: "#a78bfa" },
};

export const XP = {
  handPlayed: 2,
  handWon: 10,
  /** extra XP per $1 of pot won, capped */
  perDollarWon: 2,
  maxPotBonus: 100,
};

export function dailyRewardXp(streak: number) {
  return Math.min(50 + (streak - 1) * 25, 250);
}

/** Avatar keys, each drawn as an icon by the Avatar component. */
export const AVATARS = [
  "fish",
  "paw",
  "cat",
  "dog",
  "bug",
  "spider",
  "feather",
  "flame",
  "alien",
  "robot",
  "skull",
  "ghost",
  "ufo",
  "crown",
  "cards",
  "clover",
];

export const AVATAR_COLORS: Record<string, string> = {
  fish: "#38bdf8",
  paw: "#a1a1aa",
  cat: "#fb923c",
  dog: "#d6a16b",
  bug: "#4ade80",
  spider: "#f472b6",
  feather: "#facc15",
  flame: "#f87171",
  alien: "#a3e635",
  robot: "#94a3b8",
  skull: "#e5e7eb",
  ghost: "#c4b5fd",
  ufo: "#2dd4bf",
  crown: "#fbbf24",
  cards: "#c4b5fd",
  clover: "#22c55e",
};

/** Accounts made before icons stored an emoji avatar: the icon each one now shows. */
export const LEGACY_AVATARS: Record<string, string> = {
  "\u{1F988}": "fish",
  "\u{1F43A}": "paw",
  "\u{1F98A}": "cat",
  "\u{1F43B}": "dog",
  "\u{1F42F}": "cat",
  "\u{1F981}": "crown",
  "\u{1F438}": "bug",
  "\u{1F419}": "spider",
  "\u{1F985}": "feather",
  "\u{1F432}": "flame",
  "\u{1F47D}": "alien",
  "\u{1F916}": "robot",
  "\u{1F480}": "skull",
  "\u{1F3A9}": "ghost",
  "\u{1F0CF}": "cards",
  "\u{1F340}": "clover",
};
