/** Names and ids for the computer players. Safe to import in the browser (no game logic here). */
export type BotLevel = "noob" | "pro" | "hacker";
export const BOT_LEVELS: BotLevel[] = ["noob", "pro", "hacker"];

/** A bot's userId is "bot:<level>:<random>"; real accounts never start with "bot:". */
export const BOT_PREFIX = "bot:";
export const isBotId = (id: string) => id.startsWith(BOT_PREFIX);
export const botLevelOf = (id: string): BotLevel | null => {
  if (!isBotId(id)) return null;
  const l = id.split(":")[1] as BotLevel;
  return BOT_LEVELS.includes(l) ? l : null;
};

export const BOT_INFO: Record<BotLevel, { label: string; blurb: string; avatar: string; color: string }> = {
  noob: { label: "Noob", blurb: "Sloppy. Calls too much and bets on a whim.", avatar: "fish", color: "#5ec46a" },
  pro: { label: "Pro", blurb: "Sharp. Picks good hands and punishes mistakes.", avatar: "flame", color: "#ffb800" },
  hacker: { label: "Hacker", blurb: "Runs the odds on every decision and takes the best one.", avatar: "robot", color: "#ff5c7a" },
};
export const botName = (level: BotLevel, n: number) => `${BOT_INFO[level].label}Bot${n > 1 ? ` ${n}` : ""}`;
