/** Cases: what's inside and the exact odds. Shared by the server, the page and the fairness check. */
import { CHIP } from "../config";

/** Rarity, lowest to highest, named after poker hands. */
export const TIERS = [
  { name: "High Card", color: "#8a8fa8" },
  { name: "Pair", color: "#4c8dff" },
  { name: "Two Pair", color: "#8b5cf6" },
  { name: "Full House", color: "#e24bd0" },
  { name: "Quads", color: "#ef4444" },
  { name: "Royal Flush", color: "#ffb800" },
] as const;

/** Odds are out of this many. */
export const ROLLS = 100_000;

/** [chips paid, chances out of 100,000] for each tier. */
type CaseDef = { id: "fish" | "shark" | "whale"; name: string; price: number; color: string; prizes: readonly (readonly [number, number])[] };

export const CASES: readonly CaseDef[] = [
  {
    id: "fish",
    name: "Fish Case",
    price: 50 * CHIP,
    color: "#38bdf8",
    prizes: [
      [10, 45_600],
      [25, 25_000],
      [50, 15_000],
      [100, 9_000],
      [250, 4_500],
      [1_000, 900],
    ],
  },
  {
    id: "shark",
    name: "Shark Case",
    price: 250 * CHIP,
    color: "#8b5cf6",
    prizes: [
      [50, 50_160],
      [100, 22_000],
      [250, 14_000],
      [500, 9_000],
      [1_250, 4_400],
      [12_500, 440],
    ],
  },
  {
    id: "whale",
    name: "Whale Case",
    price: 1_000 * CHIP,
    color: "#ffb800",
    prizes: [
      [100, 52_050],
      [400, 24_000],
      [1_000, 12_000],
      [2_500, 8_000],
      [7_500, 3_750],
      [100_000, 200],
    ],
  },
];

export const caseById = (id: string) => CASES.find((c) => c.id === id);
export const prizeOf = (c: CaseDef, tier: number) => c.prizes[tier][0] * CHIP;

/** Which tier a roll from 0 to 99,999 wins: low rolls are common, high rolls are rare. */
export function tierOf(c: CaseDef, roll: number): number {
  let edge = 0;
  for (let i = 0; i < c.prizes.length; i++) {
    edge += c.prizes[i][1];
    if (roll < edge) return i;
  }
  throw new Error("roll out of range");
}

/** Share of the price paid back on average. */
export const returnOf = (c: CaseDef) => c.prizes.reduce((a, [v, w]) => a + v * CHIP * w, 0) / ROLLS / c.price;
