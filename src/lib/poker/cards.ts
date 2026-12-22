import { createHash } from "crypto";

export const RANKS = "23456789TJQKA";
export const SUITS = "shdc";

export function freshDeck(): string[] {
  const d: string[] = [];
  for (const s of SUITS) for (const r of RANKS) d.push(r + s);
  return d;
}

/**
 * Deterministic, verifiable shuffle of any list (see fair.ts for how a hand uses it).
 *
 * Fisher-Yates where the j-th random number is the first 6 bytes of
 * sha256(`${seed}:${j}`) interpreted as an integer, reduced with rejection sampling.
 */
export function shuffleFromSeed<T>(list: T[], seed: string): T[] {
  const deck = [...list];
  let counter = 0;
  const rand = (maxExclusive: number) => {
    const limit = Math.floor(2 ** 48 / maxExclusive) * maxExclusive;
    for (;;) {
      const h = createHash("sha256").update(`${seed}:${counter++}`).digest();
      const n = h.readUIntBE(0, 6);
      if (n < limit) return n % maxExclusive;
    }
  };
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function sha256Hex(s: string) {
  return createHash("sha256").update(s).digest("hex");
}
