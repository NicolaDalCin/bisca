import { Card, DeckKind, FrenchSuit, ItalianSuit, Suit } from './types';

export const ITALIAN_SUITS: ItalianSuit[] = ['denari', 'coppe', 'spade', 'bastoni'];
export const FRENCH_SUITS: FrenchSuit[] = ['diamonds', 'hearts', 'spades', 'clubs'];

export const ITALIAN_TO_FRENCH_SUIT: Record<ItalianSuit, FrenchSuit> = {
  denari: 'diamonds',
  coppe: 'hearts',
  spade: 'spades',
  bastoni: 'clubs',
};

export const FRENCH_TO_ITALIAN_SUIT: Record<FrenchSuit, ItalianSuit> = {
  diamonds: 'denari',
  hearts: 'coppe',
  spades: 'spade',
  clubs: 'bastoni',
};

export const SUIT_NAMES_IT: Record<Suit, string> = {
  denari: 'Denari',
  coppe: 'Coppe',
  spade: 'Spade',
  bastoni: 'Bastoni',
  diamonds: 'Quadri',
  hearts: 'Cuori',
  spades: 'Picche',
  clubs: 'Fiori',
};

export function createDeck(kind: DeckKind): Card[] {
  const cards: Card[] = [];

  if (kind === 'italian40') {
    for (const suit of ITALIAN_SUITS) {
      for (let rank = 1; rank <= 10; rank++) {
        cards.push({
          id: `${suit}-${rank}`,
          suit,
          rank,
          deck: 'italian40',
        });
      }
    }
    return cards;
  }

  const startRank = kind === 'french36' ? 6 : 2;
  for (const suit of FRENCH_SUITS) {
    for (let rank = startRank; rank <= 14; rank++) {
      cards.push({
        id: `${suit}-${rank}`,
        suit,
        rank,
        deck: kind,
      });
    }
  }
  return cards;
}

/** Fisher-Yates shuffle returning a new array */
export function shuffleDeck<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getCardRankLabel(card: Card, style: 'trevigiane' | 'francesi'): string {
  if (card.deck === 'italian40') {
    if (style === 'trevigiane') {
      switch (card.rank) {
        case 1:
          return 'A';
        case 8:
          return 'F';
        case 9:
          return 'C';
        case 10:
          return 'R';
        default:
          return String(card.rank);
      }
    } else {
      switch (card.rank) {
        case 1:
          return 'A';
        case 8:
          return 'J';
        case 9:
          return 'Q';
        case 10:
          return 'K';
        default:
          return String(card.rank);
      }
    }
  }

  // French 36 / 52
  switch (card.rank) {
    case 11:
      return style === 'trevigiane' ? 'F' : 'J';
    case 12:
      return style === 'trevigiane' ? 'C' : 'Q';
    case 13:
      return style === 'trevigiane' ? 'R' : 'K';
    case 14:
      return 'A';
    default:
      return String(card.rank);
  }
}

export function getCardFullNameIT(card: Card): string {
  const suitLabel = SUIT_NAMES_IT[card.suit];
  if (card.deck === 'italian40') {
    const rankMap: Record<number, string> = {
      1: 'Asso',
      8: 'Fante',
      9: 'Cavallo',
      10: 'Re',
    };
    const r = rankMap[card.rank] ?? String(card.rank);
    return `${r} di ${suitLabel}`;
  }
  const rankMap: Record<number, string> = {
    11: 'Jack',
    12: 'Donna',
    13: 'Re',
    14: 'Asso',
  };
  const r = rankMap[card.rank] ?? String(card.rank);
  return `${r} di ${suitLabel}`;
}

export function resolveVisualSuit(
  suit: Suit,
  style: 'trevigiane' | 'francesi'
): ItalianSuit | FrenchSuit {
  if (style === 'trevigiane') {
    if (suit in FRENCH_TO_ITALIAN_SUIT) {
      return FRENCH_TO_ITALIAN_SUIT[suit as FrenchSuit];
    }
    return suit as ItalianSuit;
  } else {
    if (suit in ITALIAN_TO_FRENCH_SUIT) {
      return ITALIAN_TO_FRENCH_SUIT[suit as ItalianSuit];
    }
    return suit as FrenchSuit;
  }
}
