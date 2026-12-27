import {
  Card,
  GameAction,
  GameClientView,
  GameVariants,
  Player,
  Suit,
  TrickCard,
  TressetteTeamBreakdown,
} from '../types';
import { createDeck, getCardFullNameIT, shuffleDeck } from '../deck';
import {
  BaseGameEngine,
  BotObservation,
  Determinization,
  EngineActionResult,
} from './BaseGameEngine';

const TRESSETTE_STRENGTH: Record<number, number> = {
  3: 10,
  2: 9,
  1: 8, // Asso
  10: 7, // Re
  9: 6, // Cavallo
  8: 5, // Fante
  7: 4,
  6: 3,
  5: 2,
  4: 1,
};

const TRESSETTE_THIRDS: Record<number, number> = {
  1: 3,
  3: 1,
  2: 1,
  10: 1,
  9: 1,
  8: 1,
};

export class TressetteEngine extends BaseGameEngine {
  private deck: Card[] = [];
  private hands: Map<string, Card[]> = new Map();
  private captured: Map<string, Card[]> = new Map();
  private cumulativeScores: Map<string, number> = new Map();
  private tableCards: TrickCard[] = [];
  private lastTrick?: { cards: TrickCard[]; winnerId: string };
  private lastDrawn: { playerId: string; card: Card }[] = [];
  private currentTurnIndex = 0;
  private startingPlayerIndex = 0;
  private pendingTrickWinnerId: string | null = null;
  private lastTrickWinnerKey: string | null = null;
  private roundBreakdown: TressetteTeamBreakdown[] = [];
  private seenPlayedCards: Set<string> = new Set();
  private voidSuits: Map<string, Set<Suit>> = new Map();
  private knownCards: Map<string, Card[]> = new Map();
  private removedCard: Card | null = null;

  constructor(players: Player[], variants: GameVariants) {
    super('tressette', players, variants);
  }

  private get isTeamGame(): boolean {
    return this.players.length === 4;
  }

  private get targetScore(): number {
    return this.variants.tressetteTargetScore ?? 21;
  }

  private get scoreKeys(): string[] {
    if (this.isTeamGame) return ['team-0', 'team-1'];
    return this.players.map((p) => p.id);
  }

  public start(): void {
    this.cumulativeScores.clear();
    for (const key of this.scoreKeys) {
      this.cumulativeScores.set(key, 0);
    }
    this.roundNumber = 1;
    this.startingPlayerIndex = 0;
    this.startRound();
  }

  private startRound(): void {
    this.deck = shuffleDeck(createDeck('italian40'));
    this.hands.clear();
    this.captured.clear();
    this.tableCards = [];
    this.lastTrick = undefined;
    this.lastDrawn = [];
    this.pendingTrickWinnerId = null;
    this.lastTrickWinnerKey = null;
    this.roundBreakdown = [];
    this.winnerIds = [];
    this.winnerLabel = undefined;
    this.seenPlayedCards.clear();
    this.voidSuits.clear();
    this.knownCards.clear();
    this.removedCard = null;

    // In 3-player Tressette, remove one random 2 (39 cards -> 13 cards dealt to each player)
    if (this.players.length === 3) {
      const twoIdx = this.deck.findIndex((c) => c.rank === 2);
      if (twoIdx >= 0) {
        const [removed] = this.deck.splice(twoIdx, 1);
        this.removedCard = removed;
        this.seenPlayedCards.add(removed.id);
      }
    }

    for (const key of this.scoreKeys) {
      this.captured.set(key, []);
    }

    const cardsPerPlayer = this.players.length === 3 ? 13 : 10;
    for (const player of this.players) {
      const hand = this.deck.splice(0, cardsPerPlayer);
      this.hands.set(player.id, hand);
      this.voidSuits.set(player.id, new Set());
      this.knownCards.set(player.id, []);
    }

    if (this.roundNumber === 1) {
      const fourDenariOwner = this.players.findIndex((p) =>
        (this.hands.get(p.id) ?? []).some((c) => c.suit === 'denari' && c.rank === 4)
      );
      this.currentTurnIndex = fourDenariOwner >= 0 ? fourDenariOwner : 0;
    } else {
      this.currentTurnIndex = this.startingPlayerIndex % this.players.length;
    }

    this.phase = 'playing';
    const removedNote = this.removedCard
      ? ` (tolto il ${getCardFullNameIT(this.removedCard)})`
      : '';
    this.lastActionText = `Smazzata ${this.roundNumber} di Tressette${removedNote}! Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
    this.emitEffect('card_play', undefined, this.lastActionText);
  }

  private getLegalCardIds(playerId: string): string[] {
    const hand = this.hands.get(playerId) ?? [];
    if (this.tableCards.length === 0) {
      return hand.map((c) => c.id);
    }
    const leadSuit = this.tableCards[0].card.suit;
    const matchingSuit = hand.filter((c) => c.suit === leadSuit);
    if (matchingSuit.length > 0) {
      return matchingSuit.map((c) => c.id);
    }
    return hand.map((c) => c.id);
  }

  public getLegalActions(playerId: string): GameAction[] {
    if (this.phase !== 'playing') return [];
    if (this.players[this.currentTurnIndex]?.id !== playerId) return [];
    return this.getLegalCardIds(playerId).map((cardId) => ({
      type: 'PLAY_CARD',
      cardId,
    }));
  }

  public getObservation(playerId: string): BotObservation {
    const myHand = [...(this.hands.get(playerId) ?? [])];
    const handCounts: Record<string, number> = {};
    const voidSuits: Record<string, Suit[]> = {};
    const knownOpponentCards: Record<string, Card[]> = {};

    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
      if (p.id !== playerId) {
        voidSuits[p.id] = Array.from(this.voidSuits.get(p.id) ?? []);
        const known = this.knownCards.get(p.id) ?? [];
        if (known.length > 0) {
          knownOpponentCards[p.id] = known.map((c) => ({ ...c }));
        }
      }
    }

    const seen = new Set<string>(this.seenPlayedCards);
    if (this.removedCard) seen.add(this.removedCard.id);
    for (const tc of this.tableCards) seen.add(tc.card.id);
    for (const key of this.scoreKeys) {
      for (const c of this.captured.get(key) ?? []) seen.add(c.id);
    }

    return {
      gameType: 'tressette',
      deckKind: 'italian40',
      observerId: playerId,
      myHand,
      seenCardIds: Array.from(seen),
      knownOpponentCards,
      voidSuits,
      handCounts,
      deckCount: this.deck.length,
      bottomTrumpCard: null,
    };
  }

  public cloneWithDeterminization(
    _observerId: string,
    det: Determinization
  ): BaseGameEngine {
    const clone = new TressetteEngine(this.players, this.variants);
    this.copyCommonFieldsInto(clone);
    clone.deck = det.deck.map((c) => ({ ...c }));
    clone.hands = new Map();
    for (const p of this.players) {
      clone.hands.set(p.id, (det.hands[p.id] ?? []).map((c) => ({ ...c })));
    }
    clone.captured = new Map();
    for (const [k, pile] of this.captured.entries()) {
      clone.captured.set(k, pile.map((c) => ({ ...c })));
    }
    clone.cumulativeScores = new Map(this.cumulativeScores);
    clone.tableCards = this.tableCards.map((tc) => ({ playerId: tc.playerId, card: { ...tc.card } }));
    clone.lastTrick = this.lastTrick
      ? {
          winnerId: this.lastTrick.winnerId,
          cards: this.lastTrick.cards.map((tc) => ({ playerId: tc.playerId, card: { ...tc.card } })),
        }
      : undefined;
    clone.lastDrawn = this.lastDrawn.map((d) => ({ playerId: d.playerId, card: { ...d.card } }));
    clone.currentTurnIndex = this.currentTurnIndex;
    clone.startingPlayerIndex = this.startingPlayerIndex;
    clone.pendingTrickWinnerId = this.pendingTrickWinnerId;
    clone.lastTrickWinnerKey = this.lastTrickWinnerKey;
    clone.roundBreakdown = this.roundBreakdown.map((b) => ({ ...b }));
    clone.seenPlayedCards = new Set(this.seenPlayedCards);
    clone.removedCard = this.removedCard ? { ...this.removedCard } : null;
    clone.voidSuits = new Map();
    for (const [k, s] of this.voidSuits.entries()) {
      clone.voidSuits.set(k, new Set(s));
    }
    clone.knownCards = new Map();
    for (const [k, list] of this.knownCards.entries()) {
      clone.knownCards.set(k, list.map((c) => ({ ...c })));
    }
    return clone;
  }

  public evaluateState(playerId: string): number {
    const myKey = this.getScoreKey(playerId, this.isTeamGame);
    const myThirds =
      this.calculateThirds(this.captured.get(myKey) ?? []) +
      (this.lastTrickWinnerKey === myKey ? 3 : 0);
    const oppKeys = this.scoreKeys.filter((k) => k !== myKey);
    const maxOppThirds =
      oppKeys.length > 0
        ? Math.max(
            ...oppKeys.map(
              (k) =>
                this.calculateThirds(this.captured.get(k) ?? []) +
                (this.lastTrickWinnerKey === k ? 3 : 0)
            )
          )
        : 0;

    let score = myThirds - maxOppThirds;
    const hand = this.hands.get(playerId) ?? [];
    for (const c of hand) {
      if (c.rank === 3) score += 1.6;
      else if (c.rank === 2) score += 1.1;
      else if (c.rank === 1) score += 1.4;
    }

    if (this.phase === 'round_over' || this.phase === 'game_over') {
      if (myThirds > maxOppThirds) score += 15;
      else if (maxOppThirds > myThirds) score -= 15;
    }

    return score;
  }

  public handleAction(playerId: string, action: GameAction): EngineActionResult {
    if (action.type === 'NEXT_ROUND') {
      if (this.phase !== 'round_over') {
        return { ok: false, error: 'La smazzata non è ancora finita.' };
      }
      this.roundNumber += 1;
      this.startingPlayerIndex = (this.startingPlayerIndex + 1) % this.players.length;
      this.startRound();
      return { ok: true };
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida per Tressette.' };
    }

    if (this.phase !== 'playing') {
      return { ok: false, error: 'Attendi la risoluzione della mano.' };
    }

    const currentPlayer = this.players[this.currentTurnIndex];
    if (currentPlayer.id !== playerId) {
      return { ok: false, error: 'Non è il tuo turno.' };
    }

    const legalIds = this.getLegalCardIds(playerId);
    if (!legalIds.includes(action.cardId)) {
      return {
        ok: false,
        error: 'Devi rispondere al seme di mano!',
      };
    }

    const hand = this.hands.get(playerId) ?? [];
    const card = this.removeCardFromHand(hand, action.cardId);
    if (!card) {
      return { ok: false, error: 'Carta non trovata in mano.' };
    }

    // Deduce void suit when player fails to follow lead suit
    if (this.tableCards.length > 0) {
      const leadSuit = this.tableCards[0].card.suit;
      if (card.suit !== leadSuit) {
        if (!this.voidSuits.has(playerId)) this.voidSuits.set(playerId, new Set());
        this.voidSuits.get(playerId)!.add(leadSuit);
      }
    }

    // Remove from known opponent draws once played
    const known = this.knownCards.get(playerId);
    if (known) {
      this.knownCards.set(
        playerId,
        known.filter((c) => c.id !== card.id)
      );
    }

    this.seenPlayedCards.add(card.id);
    this.tableCards.push({ playerId, card });
    this.lastActionText = `${currentPlayer.nickname} gioca ${getCardFullNameIT(card)}.`;
    this.emitEffect('card_play', playerId);

    if (this.tableCards.length === this.players.length) {
      const winnerId = this.determineTrickWinner(this.tableCards);
      this.pendingTrickWinnerId = winnerId;
      this.phase = 'trick_resolve';
      this.lastActionText = `${this.getPlayerName(winnerId)} vince la presa!`;
      return { ok: true, scheduleResolveMs: 2200 };
    }

    this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
    return { ok: true };
  }

  public resolvePendingTransition(): boolean {
    if (this.phase !== 'trick_resolve' || !this.pendingTrickWinnerId) {
      return false;
    }

    const winnerId = this.pendingTrickWinnerId;
    const winnerIndex = this.players.findIndex((p) => p.id === winnerId);
    const winnerKey = this.getScoreKey(winnerId, this.isTeamGame);

    const pile = this.captured.get(winnerKey) ?? [];
    for (const tc of this.tableCards) {
      pile.push(tc.card);
    }
    this.captured.set(winnerKey, pile);
    this.lastTrickWinnerKey = winnerKey;

    this.lastTrick = {
      cards: [...this.tableCards],
      winnerId,
    };
    this.tableCards = [];
    this.pendingTrickWinnerId = null;
    this.emitEffect('trick_win', winnerId);

    // 2-player Tressette: draw 1 card each face-up
    this.lastDrawn = [];
    if (this.deck.length >= this.players.length) {
      for (let offset = 0; offset < this.players.length; offset++) {
        const idx = (winnerIndex + offset) % this.players.length;
        const p = this.players[idx];
        const drawn = this.deck.shift();
        if (drawn) {
          this.hands.get(p.id)?.push(drawn);
          this.lastDrawn.push({ playerId: p.id, card: drawn });
          // Track revealed draw and clear void suit for that suit
          const known = this.knownCards.get(p.id) ?? [];
          known.push({ ...drawn });
          this.knownCards.set(p.id, known);
          this.voidSuits.get(p.id)?.delete(drawn.suit);
        }
      }
    }

    const anyCardsLeft = this.players.some((p) => (this.hands.get(p.id)?.length ?? 0) > 0);
    if (!anyCardsLeft) {
      this.finishRound();
      return true;
    }

    this.currentTurnIndex = winnerIndex;
    this.phase = 'playing';
    this.lastActionText = `Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
    return true;
  }

  private determineTrickWinner(trick: TrickCard[]): string {
    const leadSuit = trick[0].card.suit;
    let best = trick[0];
    for (let i = 1; i < trick.length; i++) {
      const challenger = trick[i];
      if (
        challenger.card.suit === leadSuit &&
        TRESSETTE_STRENGTH[challenger.card.rank] > TRESSETTE_STRENGTH[best.card.rank]
      ) {
        best = challenger;
      }
    }
    return best.playerId;
  }

  private calculateThirds(cards: Card[]): number {
    return cards.reduce((sum, c) => sum + (TRESSETTE_THIRDS[c.rank] ?? 0), 0);
  }

  private finishRound(): void {
    this.roundBreakdown = this.scoreKeys.map((key, idx) => {
      const pile = this.captured.get(key) ?? [];
      const gotLast = this.lastTrickWinnerKey === key;
      const rawThirds = this.calculateThirds(pile) + (gotLast ? 3 : 0);
      const roundPoints = Math.floor(rawThirds / 3);
      const cumulative = (this.cumulativeScores.get(key) ?? 0) + roundPoints;
      this.cumulativeScores.set(key, cumulative);

      return {
        key,
        label: this.isTeamGame ? this.getTeamLabel(idx as 0 | 1) : this.getPlayerName(key),
        rawThirds,
        roundPoints,
        gotLastTrick: gotLast,
        cumulativeScore: cumulative,
      };
    });

    const sorted = [...this.roundBreakdown].sort(
      (a, b) => b.cumulativeScore - a.cumulativeScore
    );
    const top = sorted[0];
    const second = sorted[1];
    const scoreSummary = this.roundBreakdown.map((b) => b.cumulativeScore).join(' - ');
    const reached = top && top.cumulativeScore >= this.targetScore;
    const uniqueWinner = reached && (!second || top.cumulativeScore > second.cumulativeScore);

    if (uniqueWinner) {
      this.phase = 'game_over';
      if (this.isTeamGame) {
        const teamIdx = top.key === 'team-0' ? 0 : 1;
        this.winnerIds = this.players.filter((p) => p.team === teamIdx).map((p) => p.id);
        this.winnerLabel = this.getTeamLabel(teamIdx);
      } else {
        this.winnerIds = [top.key];
        this.winnerLabel = top.label;
      }
      this.lastActionText = `Partita finita! Vince ${this.winnerLabel} (${scoreSummary})!`;
      this.emitEffect('game_over', this.winnerIds[0], this.lastActionText);
    } else {
      this.phase = 'round_over';
      this.lastActionText = `Fine smazzata ${this.roundNumber}! Totale: ${scoreSummary}.`;
      this.emitEffect('round_over', undefined, this.lastActionText);
    }
  }

  public chooseMediumAction(playerId: string): GameAction | null {
    if (this.phase !== 'playing') return null;
    if (this.players[this.currentTurnIndex]?.id !== playerId) return null;

    const hand = this.hands.get(playerId) ?? [];
    const legalIds = new Set(this.getLegalCardIds(playerId));
    const legalCards = hand.filter((c) => legalIds.has(c.id));
    if (legalCards.length === 0) return null;

    if (this.tableCards.length > 0) {
      const myKey = this.getScoreKey(playerId, this.isTeamGame);
      const currentWinnerId = this.determineTrickWinner(this.tableCards);
      const teammateWinning =
        this.isTeamGame && this.getScoreKey(currentWinnerId, true) === myKey;
      const leadSuit = this.tableCards[0].card.suit;
      const currentWinnerCard = this.tableCards.reduce((best, tc) =>
        tc.card.suit === leadSuit &&
        TRESSETTE_STRENGTH[tc.card.rank] > TRESSETTE_STRENGTH[best.card.rank]
          ? tc
          : best
      ).card;

      if (!teammateWinning) {
        const winners = legalCards.filter(
          (c) =>
            c.suit === leadSuit &&
            TRESSETTE_STRENGTH[c.rank] > TRESSETTE_STRENGTH[currentWinnerCard.rank]
        );
        if (winners.length > 0) {
          winners.sort((a, b) => TRESSETTE_STRENGTH[a.rank] - TRESSETTE_STRENGTH[b.rank]);
          return { type: 'PLAY_CARD', cardId: winners[0].id };
        }
      }
    }

    legalCards.sort((a, b) => {
      const aVal = (TRESSETTE_THIRDS[a.rank] ?? 0) * 10 + TRESSETTE_STRENGTH[a.rank];
      const bVal = (TRESSETTE_THIRDS[b.rank] ?? 0) * 10 + TRESSETTE_STRENGTH[b.rank];
      return aVal - bVal;
    });
    return { type: 'PLAY_CARD', cardId: legalCards[0].id };
  }

  public getClientView(playerId: string): GameClientView {
    const myHand = this.hands.get(playerId) ?? [];
    const currentPlayerId =
      this.phase === 'playing' ? this.players[this.currentTurnIndex]?.id ?? null : null;

    const handCounts: Record<string, number> = {};
    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
    }

    const scores: Record<string, number> = {};
    const capturedCounts: Record<string, number> = {};
    for (const key of this.scoreKeys) {
      scores[key] = this.cumulativeScores.get(key) ?? 0;
      capturedCounts[key] = this.captured.get(key)?.length ?? 0;
    }

    return {
      gameType: 'tressette',
      phase: this.phase,
      currentTurnPlayerId: currentPlayerId,
      deckCount: this.deck.length,
      trumpCard: null,
      trumpSuit: null,
      myHand: [...myHand],
      playableCardIds: currentPlayerId === playerId ? this.getLegalCardIds(playerId) : [],
      handCounts,
      scores,
      isTeamGame: this.isTeamGame,
      roundNumber: this.roundNumber,
      lastActionText: this.lastActionText,
      lastEventEffect: this.lastEventEffect,
      winnerIds: this.winnerIds,
      winnerLabel: this.winnerLabel,
      specific: {
        tableCards: [...this.tableCards],
        lastTrick: this.lastTrick,
        capturedCounts,
        removedCard: this.removedCard,
        tressetteTargetScore: this.targetScore,
        tressetteLastDrawn: this.lastDrawn.length > 0 ? this.lastDrawn : undefined,
        tressetteBreakdown: this.roundBreakdown.length > 0 ? this.roundBreakdown : undefined,
      },
    };
  }
}
