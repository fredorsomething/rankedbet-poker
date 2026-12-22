const RANKS = "23456789TJQKA";

export const CATEGORY_NAMES = [
  "High Card",
  "One Pair",
  "Two Pair",
  "Three of a Kind",
  "Straight",
  "Flush",
  "Full House",
  "Four of a Kind",
  "Straight Flush",
  "Royal Flush",
] as const;

const RANK_NAMES: Record<number, [string, string]> = {
  2: ["Two", "Twos"],
  3: ["Three", "Threes"],
  4: ["Four", "Fours"],
  5: ["Five", "Fives"],
  6: ["Six", "Sixes"],
  7: ["Seven", "Sevens"],
  8: ["Eight", "Eights"],
  9: ["Nine", "Nines"],
  10: ["Ten", "Tens"],
  11: ["Jack", "Jacks"],
  12: ["Queen", "Queens"],
  13: ["King", "Kings"],
  14: ["Ace", "Aces"],
};

export type HandValue = {
  score: number; // higher is better, comparable across hands
  category: number; // index into CATEGORY_NAMES
  name: string;
  cards: string[]; // best five
};

const rankVal = (c: string) => RANKS.indexOf(c[0]) + 2;

function eval5(cards: string[]): { score: number; category: number; kick: number[] } {
  const vals = cards.map(rankVal).sort((a, b) => b - a);
  const flush = cards.every((c) => c[1] === cards[0][1]);
  const uniq = [...new Set(vals)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals[0] === 14 && vals[1] === 5) straightHigh = 5; // wheel
  }
  const counts = new Map<number, number>();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  // groups sorted by count desc then value desc
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let category: number;
  let kick: number[];
  if (straightHigh && flush) {
    category = straightHigh === 14 ? 9 : 8;
    kick = [straightHigh];
  } else if (groups[0][1] === 4) {
    category = 7;
    kick = [groups[0][0], groups[1][0]];
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = 6;
    kick = [groups[0][0], groups[1][0]];
  } else if (flush) {
    category = 5;
    kick = vals;
  } else if (straightHigh) {
    category = 4;
    kick = [straightHigh];
  } else if (groups[0][1] === 3) {
    category = 3;
    kick = groups.map((g) => g[0]);
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = 2;
    kick = groups.map((g) => g[0]);
  } else if (groups[0][1] === 2) {
    category = 1;
    kick = groups.map((g) => g[0]);
  } else {
    category = 0;
    kick = vals;
  }
  // royal flush and straight flush share ordering: treat royal as straight flush for score
  const scoreCat = category === 9 ? 8 : category;
  let score = scoreCat;
  for (let i = 0; i < 5; i++) score = score * 15 + (kick[i] || 0);
  return { score, category, kick };
}

function describe(category: number, kick: number[]): string {
  const n = (v: number, plural = false) => RANK_NAMES[v][plural ? 1 : 0];
  switch (category) {
    case 0:
      return `High Card, ${n(kick[0])}`;
    case 1:
      return `Pair of ${n(kick[0], true)}`;
    case 2:
      return `Two Pair, ${n(kick[0], true)} & ${n(kick[1], true)}`;
    case 3:
      return `Three ${n(kick[0], true)}`;
    case 4:
      return `Straight, ${n(kick[0])} high`;
    case 5:
      return `Flush, ${n(kick[0])} high`;
    case 6:
      return `Full House, ${n(kick[0], true)} full of ${n(kick[1], true)}`;
    case 7:
      return `Four ${n(kick[0], true)}`;
    case 8:
      return `Straight Flush, ${n(kick[0])} high`;
    default:
      return "Royal Flush";
  }
}

/** Best 5-card hand out of 5-7 cards. */
export function evaluate(cards: string[]): HandValue {
  let best: { score: number; category: number; kick: number[]; cards: string[] } | null = null;
  const n = cards.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
            const r = eval5(five);
            if (!best || r.score > best.score) best = { ...r, cards: five };
          }
  if (!best) throw new Error("need at least 5 cards");
  return { score: best.score, category: best.category, name: describe(best.category, best.kick), cards: best.cards };
}

/** Omaha: the best hand using exactly two of the hole cards and three of the board. */
export function evaluateOmaha(hole: string[], board: string[]): HandValue {
  let best: { score: number; category: number; kick: number[]; cards: string[] } | null = null;
  for (let a = 0; a < hole.length; a++)
    for (let b = a + 1; b < hole.length; b++)
      for (let c = 0; c < board.length; c++)
        for (let d = c + 1; d < board.length; d++)
          for (let e = d + 1; e < board.length; e++) {
            const five = [hole[a], hole[b], board[c], board[d], board[e]];
            const r = eval5(five);
            if (!best || r.score > best.score) best = { ...r, cards: five };
          }
  if (!best) throw new Error("need two hole cards and three board cards");
  return { score: best.score, category: best.category, name: describe(best.category, best.kick), cards: best.cards };
}

/** Best hand for the game: Hold'em uses any five of hole + board, Omaha exactly two plus three. */
export const bestHand = (game: "nlh" | "plo" | undefined, hole: string[], board: string[]) =>
  game === "plo" ? evaluateOmaha(hole, board) : evaluate([...hole, ...board]);
