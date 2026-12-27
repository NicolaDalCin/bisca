import {
  BriscolaTeamBreakdown,
  Card,
  GameAction,
  GameClientView,
  GameVariants,
  Player,
  Suit,
  TrickCard,
} from '../types';
import { createDeck, getCardFullNameIT, shuffleDeck } from '../deck';
import {
  BaseGameEngine,
  BotObservation,
  Determinization,
  EngineActionResult,
} from './BaseGameEngine';

const BRISCOLA_POINTS: Record<number, number> = {
  1: 11, // Asso
  3: 10, // Tre
  10: 4, // Re
  9: 3, // Cavallo
  8: 2, // Fante
};

const BRISCOLA_STRENGTH: Record<number, number> = {
  1: 10, // Asso
  3: 9,
  10: 8, // Re
  9: 7, // Cavallo
  8: 6, // Fante
  7: 5,
  6: 4,
  5: 3,
  4: 2,
  2: 1,
};

export class BriscolaEngine extends BaseGameEngine {
  private deck: Card[] = [];
  private hands: Map<string, Card[]> = new Map();
  private captured: Map<string, Card[]> = new Map();
  private setsWon: Map<string, number> = new Map();
  private tableCards: TrickCard[] = [];
  private lastTrick?: { cards: TrickCard[]; winnerId: string };
  private trumpCard: Card | null = null;
  private trumpSuit: Suit | null = null;
  private currentTurnIndex = 0;
  private startingPlayerIndex = 0;
  private pendingTrickWinnerId: string | null = null;
  private roundBreakdown: BriscolaTeamBreakdown[] = [];
  private seenPlayedCards: Set<string> = new Set();
  private removedCard: Card | null = null;

  constructor(players: Player[], variants: GameVariants) {
    super('briscola', players, variants);
  }

  private get isTeamGame(): boolean {
    return this.players.length === 4;
  }

  private get targetSets(): number {
    return this.variants.briscolaBestOf === 3 ? 2 : 1;
  }

  private get scoreKeys(): string[] {
    if (this.isTeamGame) return ['team-0', 'team-1'];
    return this.players.map((p) => p.id);
  }

  public start(): void {
    this.setsWon.clear();
    for (const key of this.scoreKeys) {
      this.setsWon.set(key, 0);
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
    this.pendingTrickWinnerId = null;
    this.roundBreakdown = [];
    this.winnerIds = [];
    this.winnerLabel = undefined;
    this.seenPlayedCards.clear();
    this.removedCard = null;

    // In 3-player Briscola, remove one random 2 (39 cards -> 3 each + 10 exact draws of 3)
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

    for (const player of this.players) {
      this.hands.set(player.id, this.deck.splice(0, 3));
    }

    const revealed = this.deck.shift()!;
    this.trumpCard = revealed;
    this.trumpSuit = revealed.suit;
    this.deck.push(revealed);

    this.currentTurnIndex = this.startingPlayerIndex % this.players.length;
    this.phase = 'playing';
    const removedNote = this.removedCard
      ? ` (tolto il ${getCardFullNameIT(this.removedCard)})`
      : '';
    this.lastActionText = `Briscola: ${getCardFullNameIT(revealed)}${removedNote}. Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
    this.emitEffect('card_play', undefined, this.lastActionText);
  }

  public getLegalActions(playerId: string): GameAction[] {
    if (this.phase !== 'playing') return [];
    if (this.players[this.currentTurnIndex]?.id !== playerId) return [];
    const hand = this.hands.get(playerId) ?? [];
    return hand.map((c) => ({ type: 'PLAY_CARD', cardId: c.id }));
  }

  public getObservation(playerId: string): BotObservation {
    const myHand = [...(this.hands.get(playerId) ?? [])];
    const handCounts: Record<string, number> = {};
    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
    }
    const seen = new Set<string>(this.seenPlayedCards);
    if (this.removedCard) seen.add(this.removedCard.id);
    for (const tc of this.tableCards) seen.add(tc.card.id);
    for (const key of this.scoreKeys) {
      for (const c of this.captured.get(key) ?? []) seen.add(c.id);
    }

    return {
      gameType: 'briscola',
      deckKind: 'italian40',
      observerId: playerId,
      myHand,
      seenCardIds: Array.from(seen),
      knownOpponentCards: {},
      voidSuits: {},
      handCounts,
      deckCount: this.deck.length,
      bottomTrumpCard: this.deck.length > 0 && this.trumpCard ? { ...this.trumpCard } : null,
    };
  }

  public cloneWithDeterminization(
    _observerId: string,
    det: Determinization
  ): BaseGameEngine {
    const clone = new BriscolaEngine(this.players, this.variants);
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
    clone.setsWon = new Map(this.setsWon);
    clone.tableCards = this.tableCards.map((tc) => ({ playerId: tc.playerId, card: { ...tc.card } }));
    clone.lastTrick = this.lastTrick
      ? {
          winnerId: this.lastTrick.winnerId,
          cards: this.lastTrick.cards.map((tc) => ({ playerId: tc.playerId, card: { ...tc.card } })),
        }
      : undefined;
    clone.trumpCard = this.trumpCard ? { ...this.trumpCard } : null;
    clone.trumpSuit = this.trumpSuit;
    clone.currentTurnIndex = this.currentTurnIndex;
    clone.startingPlayerIndex = this.startingPlayerIndex;
    clone.pendingTrickWinnerId = this.pendingTrickWinnerId;
    clone.roundBreakdown = this.roundBreakdown.map((b) => ({ ...b }));
    clone.seenPlayedCards = new Set(this.seenPlayedCards);
    clone.removedCard = this.removedCard ? { ...this.removedCard } : null;
    return clone;
  }

  public evaluateState(playerId: string): number {
    const myKey = this.getScoreKey(playerId, this.isTeamGame);
    const myPts = this.calculatePilePoints(this.captured.get(myKey) ?? []);
    const oppKeys = this.scoreKeys.filter((k) => k !== myKey);
    const maxOppPts =
      oppKeys.length > 0
        ? Math.max(...oppKeys.map((k) => this.calculatePilePoints(this.captured.get(k) ?? [])))
        : 0;
    let score = myPts - maxOppPts;

    // Bonus for unplayed value/trumps still in my hand (or teammate's in simulation)
    const hand = this.hands.get(playerId) ?? [];
    for (const c of hand) {
      const isTrump = c.suit === this.trumpSuit;
      if (isTrump) score += 2.2 + (BRISCOLA_STRENGTH[c.rank] ?? 0) * 0.45;
      else if (c.rank === 1) score += 2.5;
      else if (c.rank === 3) score += 1.6;
    }

    if (this.phase === 'game_over' || this.phase === 'round_over') {
      if (myPts > maxOppPts) score += 20;
      else if (maxOppPts > myPts) score -= 20;
    }

    return score;
  }

  public handleAction(playerId: string, action: GameAction): EngineActionResult {
    if (action.type === 'NEXT_ROUND') {
      if (this.phase !== 'round_over') {
        return { ok: false, error: 'Non è il momento di iniziare una nuova mano.' };
      }
      this.roundNumber += 1;
      this.startingPlayerIndex = (this.startingPlayerIndex + 1) % this.players.length;
      this.startRound();
      return { ok: true };
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida per Briscola.' };
    }

    if (this.phase !== 'playing') {
      return { ok: false, error: 'Attendi la fine del turno.' };
    }

    const currentPlayer = this.players[this.currentTurnIndex];
    if (currentPlayer.id !== playerId) {
      return { ok: false, error: 'Non è il tuo turno.' };
    }

    const hand = this.hands.get(playerId) ?? [];
    const card = this.removeCardFromHand(hand, action.cardId);
    if (!card) {
      return { ok: false, error: 'Carta non presente nella tua mano.' };
    }

    this.tableCards.push({ playerId, card });
    this.seenPlayedCards.add(card.id);
    this.lastActionText = `${currentPlayer.nickname} gioca ${getCardFullNameIT(card)}.`;
    this.emitEffect('card_play', playerId);

    if (this.tableCards.length === this.players.length) {
      const winnerId = this.determineTrickWinner(this.tableCards);
      this.pendingTrickWinnerId = winnerId;
      this.phase = 'trick_resolve';
      this.lastActionText = `${this.getPlayerName(winnerId)} prende la mano!`;
      return { ok: true, scheduleResolveMs: 1300 };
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
    const winnerScoreKey = this.getScoreKey(winnerId, this.isTeamGame);

    const pile = this.captured.get(winnerScoreKey) ?? [];
    for (const tc of this.tableCards) {
      pile.push(tc.card);
    }
    this.captured.set(winnerScoreKey, pile);
    this.lastTrick = {
      cards: [...this.tableCards],
      winnerId,
    };
    this.tableCards = [];
    this.pendingTrickWinnerId = null;
    this.emitEffect('trick_win', winnerId);

    if (this.deck.length >= this.players.length) {
      for (let offset = 0; offset < this.players.length; offset++) {
        const idx = (winnerIndex + offset) % this.players.length;
        const p = this.players[idx];
        const drawn = this.deck.shift();
        if (drawn) {
          this.hands.get(p.id)?.push(drawn);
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
      const bestIsTrump = best.card.suit === this.trumpSuit;
      const chalIsTrump = challenger.card.suit === this.trumpSuit;

      if (chalIsTrump && !bestIsTrump) {
        best = challenger;
      } else if (chalIsTrump === bestIsTrump && challenger.card.suit === best.card.suit) {
        if (BRISCOLA_STRENGTH[challenger.card.rank] > BRISCOLA_STRENGTH[best.card.rank]) {
          best = challenger;
        }
      } else if (
        !bestIsTrump &&
        !chalIsTrump &&
        challenger.card.suit === leadSuit &&
        best.card.suit !== leadSuit
      ) {
        best = challenger;
      }
    }
    return best.playerId;
  }

  private calculatePilePoints(cards: Card[]): number {
    return cards.reduce((sum, c) => sum + (BRISCOLA_POINTS[c.rank] ?? 0), 0);
  }

  private finishRound(): void {
    const pointsByKey: Record<string, number> = {};
    for (const key of this.scoreKeys) {
      pointsByKey[key] = this.calculatePilePoints(this.captured.get(key) ?? []);
    }

    const maxPts = Math.max(...this.scoreKeys.map((k) => pointsByKey[k] ?? 0));
    const topKeys = this.scoreKeys.filter((k) => (pointsByKey[k] ?? 0) === maxPts);
    const roundWinnerKey: string | null = topKeys.length === 1 ? topKeys[0] : null;

    if (roundWinnerKey) {
      this.setsWon.set(roundWinnerKey, (this.setsWon.get(roundWinnerKey) ?? 0) + 1);
    }

    this.roundBreakdown = this.scoreKeys.map((key, idx) => ({
      key,
      label: this.isTeamGame ? this.getTeamLabel(idx as 0 | 1) : this.getPlayerName(key),
      roundPoints: pointsByKey[key] ?? 0,
      setsWon: this.setsWon.get(key) ?? 0,
    }));

    const scoreSummary = this.scoreKeys.map((k) => pointsByKey[k] ?? 0).join(' - ');
    const matchWinnerKey = this.scoreKeys.find(
      (key) => (this.setsWon.get(key) ?? 0) >= this.targetSets
    );

    if (matchWinnerKey || (this.targetSets === 1 && !roundWinnerKey)) {
      this.phase = 'game_over';
      if (matchWinnerKey) {
        if (this.isTeamGame) {
          const teamIdx = matchWinnerKey === 'team-0' ? 0 : 1;
          this.winnerIds = this.players.filter((p) => p.team === teamIdx).map((p) => p.id);
          this.winnerLabel = this.getTeamLabel(teamIdx);
        } else {
          this.winnerIds = [matchWinnerKey];
          this.winnerLabel = this.getPlayerName(matchWinnerKey);
        }
        this.lastActionText = `Partita finita! Vince ${this.winnerLabel}!`;
      } else {
        this.winnerIds = [];
        this.winnerLabel = `Pareggio (${scoreSummary})!`;
        this.lastActionText = `Pareggio perfetto (${scoreSummary})!`;
      }
      this.emitEffect('game_over', this.winnerIds[0], this.lastActionText);
    } else {
      this.phase = 'round_over';
      this.lastActionText = roundWinnerKey
        ? `Mano ${this.roundNumber} conclusa (${scoreSummary}).`
        : `Mano ${this.roundNumber} in parità (${scoreSummary})!`;
      this.emitEffect('round_over', undefined, this.lastActionText);
    }
  }

  public chooseMediumAction(playerId: string): GameAction | null {
    if (this.phase !== 'playing') return null;
    const current = this.players[this.currentTurnIndex];
    if (!current || current.id !== playerId) return null;
    const hand = this.hands.get(playerId) ?? [];
    if (hand.length === 0) return null;

    if (this.tableCards.length > 0) {
      const myKey = this.getScoreKey(playerId, this.isTeamGame);
      const currentWinnerId = this.determineTrickWinner(this.tableCards);
      const teammateWinning =
        this.isTeamGame && this.getScoreKey(currentWinnerId, true) === myKey;
      const tablePoints = this.tableCards.reduce(
        (s, tc) => s + (BRISCOLA_POINTS[tc.card.rank] ?? 0),
        0
      );

      // In 2v2, load points if teammate is winning and last to act
      if (teammateWinning && this.tableCards.length === this.players.length - 1) {
        const nonTrumps = hand.filter((c) => c.suit !== this.trumpSuit);
        if (nonTrumps.length > 0) {
          nonTrumps.sort((a, b) => (BRISCOLA_POINTS[b.rank] ?? 0) - (BRISCOLA_POINTS[a.rank] ?? 0));
          if ((BRISCOLA_POINTS[nonTrumps[0].rank] ?? 0) >= 2) {
            return { type: 'PLAY_CARD', cardId: nonTrumps[0].id };
          }
        }
      }

      if (!teammateWinning && tablePoints >= 4) {
        const winningCards = hand.filter((card) => {
          const sim = [...this.tableCards, { playerId, card }];
          return this.determineTrickWinner(sim) === playerId;
        });
        if (winningCards.length > 0) {
          // Prefer winning without wasting trump on small points
          const nonTrumpWinners = winningCards.filter((c) => c.suit !== this.trumpSuit);
          if (tablePoints >= 10) {
            winningCards.sort(
              (a, b) =>
                (a.suit === this.trumpSuit ? 15 : 0) +
                (BRISCOLA_STRENGTH[a.rank] ?? 0) -
                ((b.suit === this.trumpSuit ? 15 : 0) + (BRISCOLA_STRENGTH[b.rank] ?? 0))
            );
            return { type: 'PLAY_CARD', cardId: winningCards[0].id };
          }
          if (nonTrumpWinners.length > 0) {
            nonTrumpWinners.sort(
              (a, b) => (BRISCOLA_STRENGTH[b.rank] ?? 0) - (BRISCOLA_STRENGTH[a.rank] ?? 0)
            );
            return { type: 'PLAY_CARD', cardId: nonTrumpWinners[0].id };
          }
        }
      }
    }

    const sorted = [...hand].sort((a, b) => {
      const aTrump = a.suit === this.trumpSuit ? 100 : 0;
      const bTrump = b.suit === this.trumpSuit ? 100 : 0;
      const aPts = (BRISCOLA_POINTS[a.rank] ?? 0) * 3 + (BRISCOLA_STRENGTH[a.rank] ?? 0);
      const bPts = (BRISCOLA_POINTS[b.rank] ?? 0) * 3 + (BRISCOLA_STRENGTH[b.rank] ?? 0);
      return aTrump + aPts - (bTrump + bPts);
    });
    return { type: 'PLAY_CARD', cardId: sorted[0].id };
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
    const briscolaSetsWon: Record<string, number> = {};
    for (const key of this.scoreKeys) {
      const pile = this.captured.get(key) ?? [];
      scores[key] = this.calculatePilePoints(pile);
      capturedCounts[key] = pile.length;
      briscolaSetsWon[key] = this.setsWon.get(key) ?? 0;
    }

    return {
      gameType: 'briscola',
      phase: this.phase,
      currentTurnPlayerId: currentPlayerId,
      deckCount: this.deck.length,
      trumpCard: this.trumpCard,
      trumpSuit: this.trumpSuit,
      myHand: [...myHand],
      playableCardIds: currentPlayerId === playerId ? myHand.map((c) => c.id) : [],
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
        briscolaSetsWon,
        briscolaTargetSets: this.targetSets,
        briscolaBreakdown: this.roundBreakdown.length > 0 ? this.roundBreakdown : undefined,
      },
    };
  }
}
