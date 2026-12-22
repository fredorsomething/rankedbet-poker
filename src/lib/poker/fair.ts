/**
 * The provably fair deal.
 *
 *  1. The server shuffles a deck with a secret seed and seals each card on its own:
 *     hash_i = sha256("i:card:salt_i"). The fingerprint of the deck is sha256(hash_0 … hash_51).
 *  2. That fingerprint is published together with the sealed random number (sha256) of every player
 *     taking part. Only then do players open their numbers, so nobody, the site included, can pick
 *     a value after seeing someone else's.
 *  3. mix = sha256("fingerprint|name=number|name=number…") shuffles the positions 0..51. The n-th card
 *     dealt is the sealed card at the n-th position of that order.
 *  4. After the hand only cards that were shown are unsealed (card + salt). The secret seed is never
 *     published, because it would give away everyone's folded cards.
 *
 * src/lib/poker/fairCheck.ts re-does all of this in the player's browser.
 */
import { createHash } from "crypto";
import { freshDeck, sha256Hex, shuffleFromSeed } from "./cards";

/** A player's part in one shuffle: the sealed number, then the number itself once opened. */
export type Mixer = { userId: string; name: string; hash: string; seed: string | null };

/** The next hand's shuffle, waiting for players to open their numbers. `seed` never leaves the server. */
export type ShuffleLock = { hand: number; seed: string; root: string; until: number; players: Mixer[] };

/** What's stored with a hand so it can be checked later. */
export type FairRecord = { hand: number; holes: number; dealt: { userId: string; name: string }[]; players: Mixer[] };

export type RevealedCard = { card: string; pos: number; salt: string } & ({ at: "board"; i: number } | { at: "hand"; name: string; i: number });
export type Proof = {
  root: string;
  hashes: string[];
  holes: number;
  dealt: string[];
  players: { name: string; hash: string; seed: string | null }[];
  cards: RevealedCard[];
};

const saltOf = (seed: string, i: number) => sha256Hex(`${seed}:salt:${i}`);

/** The secret deck and its sealed cards. */
function seal(seed: string) {
  const deck = shuffleFromSeed(freshDeck(), seed);
  const hashes = deck.map((card, i) => sha256Hex(`${i}:${card}:${saltOf(seed, i)}`));
  return { deck, hashes, root: sha256Hex(hashes.join("")) };
}
export const rootOf = (seed: string) => seal(seed).root;

/** The order sealed cards are dealt in, from everyone's opened numbers. */
export function dealOrder(root: string, players: Pick<Mixer, "name" | "seed">[]): number[] {
  const mix = sha256Hex([root, ...players.map((p) => `${p.name}=${p.seed ?? "none"}`)].join("|"));
  return shuffleFromSeed(
    Array.from({ length: 52 }, (_, i) => i),
    mix,
  );
}

export function finalDeck(lock: ShuffleLock): string[] {
  const { deck } = seal(lock.seed);
  return dealOrder(lock.root, lock.players).map((i) => deck[i]);
}

/** Open a player's number. False if it doesn't match what they sealed. */
export function openNumber(lock: ShuffleLock, userId: string, seed: string): boolean {
  const p = lock.players.find((x) => x.userId === userId);
  if (!p || createHash("sha256").update(seed).digest("hex") !== p.hash) return false;
  p.seed = seed;
  return true;
}

/** Everything needed to check a finished hand, unsealing only the cards in `show`. */
export function proofOf(seed: string, fair: FairRecord, board: string[], show: { userId: string; hole: string[] }[]): Proof {
  const { deck, hashes, root } = seal(seed);
  const open = (card: string) => {
    const pos = deck.indexOf(card);
    return { card, pos, salt: saltOf(seed, pos) };
  };
  const nameOf = (id: string) => fair.dealt.find((d) => d.userId === id)?.name ?? "";
  return {
    root,
    hashes,
    holes: fair.holes,
    dealt: fair.dealt.map((d) => d.name),
    players: fair.players.map(({ name, hash, seed }) => ({ name, hash, seed })),
    cards: [
      ...board.map((c, i) => ({ at: "board" as const, i, ...open(c) })),
      ...show.flatMap((p) => p.hole.map((c, i) => ({ at: "hand" as const, name: nameOf(p.userId), i, ...open(c) }))),
    ],
  };
}
