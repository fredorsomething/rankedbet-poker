import { createHash } from "crypto";

export const RANKS = "23456789TJQKA";
export const SUITS = "shdc";

export function freshDeck(): string[] {
  const d: string[] = [];
  for (const s of SUITS) for (const r of RANKS) d.push(r + s);
  return d;
}

/** Unbiased whole numbers from a seed: the j-th is the first 6 bytes of sha256("seed:j"), with rejection sampling. */
function numbersFromSeed(seed: string) {
  let counter = 0;
  return (maxExclusive: number) => {
    const limit = Math.floor(2 ** 48 / maxExclusive) * maxExclusive;
    for (;;) {
      const n = createHash("sha256").update(`${seed}:${counter++}`).digest().readUIntBE(0, 6);
      if (n < limit) return n % maxExclusive;
    }
  };
}

/** One number from 0 to max - 1. */
export const numberFromSeed = (seed: string, max: number) => numbersFromSeed(seed)(max);

/** Deterministic, verifiable Fisher-Yates shuffle of any list (see fair.ts and house/rounds.ts for how games use it). */
export function shuffleFromSeed<T>(list: T[], seed: string): T[] {
  const deck = [...list];
  const rand = numbersFromSeed(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function sha256Hex(s: string) {
  return createHash("sha256").update(s).digest("hex");
}
