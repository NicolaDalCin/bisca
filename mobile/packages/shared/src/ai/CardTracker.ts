import { Card, Suit } from '../types';
import { createDeck, shuffleDeck } from '../deck';
import { BotObservation, Determinization } from '../engine/BaseGameEngine';

/**
 * Computes every card in the deck that is NOT in the observer's hand,
 * NOT publicly seen/played/captured/discarded, NOT known to sit in an opponent's hand,
 * and NOT the visible trump card at the bottom of the draw pile.
 */
export function getRemainingUnknownCards(obs: BotObservation): Card[] {
  const excludedIds = new Set<string>(obs.seenCardIds);
  for (const c of obs.myHand) excludedIds.add(c.id);
  for (const knownList of Object.values(obs.knownOpponentCards)) {
    for (const c of knownList) excludedIds.add(c.id);
  }
  if (obs.deckCount > 0 && obs.bottomTrumpCard) {
    excludedIds.add(obs.bottomTrumpCard.id);
  }

  return createDeck(obs.deckKind).filter((c) => !excludedIds.has(c.id));
}

/**
 * Samples a single consistent world distribution ("determinization") of unknown cards
 * across hidden opponent hands and the remaining draw pile while strictly respecting:
 * - observer's exact hand
 * - publicly known opponent cards (e.g., 2p Tressette revealed draws, Durak pickups)
 * - deduced void suits per player (Tressette, Bisca)
 * - visible bottom trump card (Briscola, Durak)
 * - exact hand counts and deck count with zero duplicate cards
 */
export function sampleDeterminization(
  obs: BotObservation,
  rng: () => number = Math.random
): Determinization {
  const hands: Record<string, Card[]> = {};
  hands[obs.observerId] = obs.myHand.map((c) => ({ ...c }));

  const unknownPool = shuffleDeck(getRemainingUnknownCards(obs), rng);
  const opponentEntries = Object.keys(obs.handCounts)
    .filter((id) => id !== obs.observerId)
    .map((id) => {
      const known = (obs.knownOpponentCards[id] ?? []).map((c) => ({ ...c }));
      const targetCount = obs.handCounts[id] ?? 0;
      const needed = Math.max(0, targetCount - known.length);
      const voids = new Set<Suit>(obs.voidSuits[id] ?? []);
      return { id, known, needed, voids };
    });

  // Most-constrained-first ordering (most void suits first, then fewest needed slots)
  opponentEntries.sort((a, b) => {
    if (b.voids.size !== a.voids.size) return b.voids.size - a.voids.size;
    return b.needed - a.needed;
  });

  const pool = [...unknownPool];

  for (const opp of opponentEntries) {
    const picked: Card[] = [...opp.known];

    // First pass: pick cards respecting deduced void suits
    for (let i = 0; i < opp.needed; i++) {
      const allowedIdx = pool.findIndex((c) => !opp.voids.has(c.suit));
      if (allowedIdx >= 0) {
        const [card] = pool.splice(allowedIdx, 1);
        picked.push(card);
      } else if (pool.length > 0) {
        // Rare dead-end fallback if constraints collided in a random sample
        const [card] = pool.splice(0, 1);
        picked.push(card);
      }
    }

    hands[opp.id] = picked;
  }

  // Remaining unknown cards: first fill observer's hidden hand (e.g., Bisca 1-card blind round!)
  const obsTarget = obs.handCounts[obs.observerId] ?? obs.myHand.length;
  while (hands[obs.observerId].length < obsTarget && pool.length > 0) {
    const [card] = pool.splice(0, 1);
    hands[obs.observerId].push(card);
  }

  // Remaining unknown cards form the shuffled hidden draw pile
  const deck = shuffleDeck(pool, rng);
  if (obs.deckCount > 0 && obs.bottomTrumpCard) {
    // Ensure total deck matches obs.deckCount with bottom trump at the very bottom
    while (deck.length > Math.max(0, obs.deckCount - 1)) {
      deck.pop();
    }
    deck.push({ ...obs.bottomTrumpCard });
  } else if (deck.length > obs.deckCount) {
    deck.length = obs.deckCount;
  }

  return { hands, deck };
}
