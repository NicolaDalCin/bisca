import {
  Card,
  GameAction,
  GameClientView,
  GameVariants,
  Player,
  ScopaActivePlay,
  ScopaTeamBreakdown,
} from '../types';
import { createDeck, getCardFullNameIT, ITALIAN_SUITS, shuffleDeck } from '../deck';
import {
  BaseGameEngine,
  BotObservation,
  Determinization,
  EngineActionResult,
} from './BaseGameEngine';

const PRIMIERA_VALUES: Record<number, number> = {
  7: 21,
  6: 18,
  1: 16,
  5: 15,
  4: 14,
  3: 13,
  2: 12,
  8: 10,
  9: 10,
  10: 10,
};

export class ScopaEngine extends BaseGameEngine {
  private deck: Card[] = [];
  private hands: Map<string, Card[]> = new Map();
  private tableCards: Card[] = [];
  private captured: Map<string, Card[]> = new Map();
  private scopeCounts: Map<string, number> = new Map();
  private cumulativeScores: Map<string, number> = new Map();
  private currentTurnIndex = 0;
  private dealerIndex = 0;
  private lastCapturerKey: string | null = null;
  private lastCapture?: {
    playerId: string;
    playedCard: Card;
    capturedCards: Card[];
    isScopa: boolean;
  };
  private pendingPlay?: ScopaActivePlay;
  private lastScopaMoveSummary?: string;
  private pendingChoice?: {
    playerId: string;
    playedCard: Card;
    options: Card[][];
  };
  private roundBreakdown: ScopaTeamBreakdown[] = [];
  private seenPlayedCards: Set<string> = new Set();

  constructor(players: Player[], variants: GameVariants) {
    super('scopa', players, variants);
  }

  private get isTeamGame(): boolean {
    return this.players.length === 4;
  }

  private get targetScore(): number {
    return this.variants.scopaTargetScore ?? 11;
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
    this.dealerIndex = this.players.length - 1;
    this.startRound();
  }

  private startRound(): void {
    this.hands.clear();
    this.captured.clear();
    this.scopeCounts.clear();
    this.lastCapturerKey = null;
    this.lastCapture = undefined;
    this.pendingPlay = undefined;
    this.lastScopaMoveSummary = undefined;
    this.pendingChoice = undefined;
    this.roundBreakdown = [];
    this.winnerIds = [];
    this.winnerLabel = undefined;

    for (const key of this.scoreKeys) {
      this.captured.set(key, []);
      this.scopeCounts.set(key, 0);
    }

    if (this.players.length === 4) {
      // Scopa in 4 (Scopone Scientifico): tutte e 40 le carte distribuite subito (10 a testa, 0 sul tavolo)
      const fullDeck = shuffleDeck(createDeck('italian40'));
      this.tableCards = [];
      this.seenPlayedCards = new Set();
      for (const player of this.players) {
        this.hands.set(player.id, fullDeck.splice(0, 10));
      }
      this.deck = [];
    } else {
      let deck: Card[] = [];
      let initialTable: Card[] = [];
      do {
        deck = shuffleDeck(createDeck('italian40'));
        initialTable = deck.splice(0, 4);
      } while (initialTable.filter((c) => c.rank === 10).length >= 3);

      this.deck = deck;
      this.tableCards = initialTable;
      this.seenPlayedCards = new Set(initialTable.map((c) => c.id));
      this.dealThreeEach();
    }

    this.currentTurnIndex = (this.dealerIndex + 1) % this.players.length;
    this.phase = 'playing';
    this.lastActionText =
      this.players.length === 4
        ? `Scopone a 4 (10 carte a testa)! Tocca a ${this.players[this.currentTurnIndex].nickname}.`
        : `Nuova smazzata di Scopa! Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
    this.emitEffect('card_play', undefined, this.lastActionText);
  }

  private dealThreeEach(): void {
    for (const player of this.players) {
      this.hands.set(player.id, this.deck.splice(0, 3));
    }
  }

  /**
   * Napoli estesa: richiede Asso (1), Due (2) e Tre (3) di Denari (+3 pt di base),
   * più +1 pt per ogni Denari consecutivo successivo (4, 5, ..., fino a 10).
   */
  public computeNapoli(cards: Card[]): number {
    const denariRanks = new Set(
      cards.filter((c) => c.suit === 'denari').map((c) => c.rank)
    );
    if (!denariRanks.has(1) || !denariRanks.has(2) || !denariRanks.has(3)) {
      return 0;
    }
    let run = 3;
    while (run < 10 && denariRanks.has(run + 1)) {
      run += 1;
    }
    return run;
  }

  public findCaptureOptions(playedCard: Card, table: Card[]): Card[][] {
    // Regola "Asso Piglia Tutto":
    // - con carte sul tavolo raccoglie TUTTO
    // - su tavolo vuoto prende se stesso (non resta sul tavolo e non vale Scopa)
    if (playedCard.rank === 1) {
      return table.length > 0 ? [[...table]] : [[]];
    }

    const exactSingles = table.filter((c) => c.rank === playedCard.rank);
    if (exactSingles.length > 0) {
      return exactSingles.map((c) => [c]);
    }

    const results: Card[][] = [];
    const target = playedCard.rank;

    const backtrack = (startIdx: number, current: Card[], sum: number) => {
      if (sum === target && current.length >= 2) {
        results.push([...current]);
        return;
      }
      if (sum >= target) return;
      for (let i = startIdx; i < table.length; i++) {
        current.push(table[i]);
        backtrack(i + 1, current, sum + table[i].rank);
        current.pop();
      }
    };

    backtrack(0, [], 0);
    return results;
  }

  public getLegalActions(playerId: string): GameAction[] {
    if (this.phase === 'choosing_capture' && this.pendingChoice?.playerId === playerId) {
      return this.pendingChoice.options.map((_, idx) => ({
        type: 'CHOOSE_CAPTURE',
        optionIndex: idx,
      }));
    }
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
    for (const c of this.tableCards) seen.add(c.id);
    if (this.pendingChoice) seen.add(this.pendingChoice.playedCard.id);
    if (this.pendingPlay) seen.add(this.pendingPlay.playedCard.id);
    for (const key of this.scoreKeys) {
      for (const c of this.captured.get(key) ?? []) seen.add(c.id);
    }

    return {
      gameType: 'scopa',
      deckKind: 'italian40',
      observerId: playerId,
      myHand,
      seenCardIds: Array.from(seen),
      knownOpponentCards: {},
      voidSuits: {},
      handCounts,
      deckCount: this.deck.length,
      bottomTrumpCard: null,
    };
  }

  public cloneWithDeterminization(
    _observerId: string,
    det: Determinization
  ): BaseGameEngine {
    const clone = new ScopaEngine(this.players, this.variants);
    this.copyCommonFieldsInto(clone);
    clone.deck = det.deck.map((c) => ({ ...c }));
    clone.hands = new Map();
    for (const p of this.players) {
      clone.hands.set(p.id, (det.hands[p.id] ?? []).map((c) => ({ ...c })));
    }
    clone.tableCards = this.tableCards.map((c) => ({ ...c }));
    clone.captured = new Map();
    for (const [k, pile] of this.captured.entries()) {
      clone.captured.set(k, pile.map((c) => ({ ...c })));
    }
    clone.scopeCounts = new Map(this.scopeCounts);
    clone.cumulativeScores = new Map(this.cumulativeScores);
    clone.currentTurnIndex = this.currentTurnIndex;
    clone.dealerIndex = this.dealerIndex;
    clone.lastCapturerKey = this.lastCapturerKey;
    clone.lastCapture = this.lastCapture
      ? {
          playerId: this.lastCapture.playerId,
          playedCard: { ...this.lastCapture.playedCard },
          capturedCards: this.lastCapture.capturedCards.map((c) => ({ ...c })),
          isScopa: this.lastCapture.isScopa,
        }
      : undefined;
    clone.pendingPlay = this.pendingPlay
      ? {
          ...this.pendingPlay,
          playedCard: { ...this.pendingPlay.playedCard },
          capturedCards: this.pendingPlay.capturedCards.map((c) => ({ ...c })),
        }
      : undefined;
    clone.lastScopaMoveSummary = this.lastScopaMoveSummary;
    clone.pendingChoice = this.pendingChoice
      ? {
          playerId: this.pendingChoice.playerId,
          playedCard: { ...this.pendingChoice.playedCard },
          options: this.pendingChoice.options.map((o) => o.map((c) => ({ ...c }))),
        }
      : undefined;
    clone.roundBreakdown = this.roundBreakdown.map((b) => ({ ...b }));
    clone.seenPlayedCards = new Set(this.seenPlayedCards);
    return clone;
  }

  public evaluateState(playerId: string): number {
    const myKey = this.getScoreKey(playerId, this.isTeamGame);
    const oppKey = this.scoreKeys.find((k) => k !== myKey) ?? myKey;
    const myPile = this.captured.get(myKey) ?? [];
    const oppPile = this.captured.get(oppKey) ?? [];

    const myDenari = myPile.filter((c) => c.suit === 'denari').length;
    const oppDenari = oppPile.filter((c) => c.suit === 'denari').length;
    const mySette = myPile.some((c) => c.suit === 'denari' && c.rank === 7) ? 1 : 0;
    const oppSette = oppPile.some((c) => c.suit === 'denari' && c.rank === 7) ? 1 : 0;
    const myReBello = myPile.some((c) => c.suit === 'denari' && c.rank === 10) ? 1 : 0;
    const oppReBello = oppPile.some((c) => c.suit === 'denari' && c.rank === 10) ? 1 : 0;
    const myNapoli = this.computeNapoli(myPile);
    const oppNapoli = this.computeNapoli(oppPile);
    const myPrim = this.computePrimiera(myPile);
    const oppPrim = this.computePrimiera(oppPile);
    const myScope = this.scopeCounts.get(myKey) ?? 0;
    const oppScope = this.scopeCounts.get(oppKey) ?? 0;

    // Dense fractional proxy + exact scope, settebello, Re Bello & Napoli estesa weighting
    let score =
      (myScope - oppScope) * 18 +
      (mySette - oppSette) * 16 +
      (myReBello - oppReBello) * 16 +
      (myNapoli - oppNapoli) * 14;
    score += (myPile.length - oppPile.length) * 1.4;
    score += (myDenari - oppDenari) * 3.2;
    score += (myPrim - oppPrim) * 0.25;

    // Penalize leaving easy Scopa table sum <= 10 for opponent when mid-round
    if (this.phase === 'playing') {
      const tableSum = this.tableCards.reduce((s, c) => s + c.rank, 0);
      if (this.tableCards.length > 0 && tableSum <= 10) {
        score -= 4.5;
      }
    }

    if (this.phase === 'round_over' || this.phase === 'game_over') {
      const myCum = this.cumulativeScores.get(myKey) ?? 0;
      const oppCum = this.cumulativeScores.get(oppKey) ?? 0;
      score += (myCum - oppCum) * 12;
      if (this.winnerIds.includes(playerId)) score += 30;
    }

    return score;
  }

  public handleAction(playerId: string, action: GameAction): EngineActionResult {
    if (action.type === 'NEXT_ROUND') {
      if (this.phase !== 'round_over') {
        return { ok: false, error: 'La smazzata non è ancora terminata.' };
      }
      this.roundNumber += 1;
      this.dealerIndex = (this.dealerIndex + 1) % this.players.length;
      this.startRound();
      return { ok: true };
    }

    if (action.type === 'CHOOSE_CAPTURE') {
      if (this.phase !== 'choosing_capture' || !this.pendingChoice) {
        return { ok: false, error: 'Nessuna scelta di presa attiva.' };
      }
      if (this.pendingChoice.playerId !== playerId) {
        return { ok: false, error: 'Non tocca a te scegliere la presa.' };
      }
      const chosen = this.pendingChoice.options[action.optionIndex];
      if (!chosen) {
        return { ok: false, error: 'Combinazione non valida.' };
      }
      const playedCard = this.pendingChoice.playedCard;
      this.pendingChoice = undefined;
      return this.stageCapturePlay(playerId, playedCard, chosen);
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida per Scopa.' };
    }

    if (this.phase !== 'playing') {
      return { ok: false, error: 'Attendi la risoluzione della giocata.' };
    }

    const currentPlayer = this.players[this.currentTurnIndex];
    if (currentPlayer.id !== playerId) {
      return { ok: false, error: 'Non è il tuo turno.' };
    }

    const hand = this.hands.get(playerId) ?? [];
    const card = this.removeCardFromHand(hand, action.cardId);
    if (!card) {
      return { ok: false, error: 'Carta non trovata in mano.' };
    }

    this.seenPlayedCards.add(card.id);
    const options = this.findCaptureOptions(card, this.tableCards);

    if (options.length === 0) {
      return this.stageDropPlay(playerId, card);
    }

    if (options.length === 1) {
      return this.stageCapturePlay(playerId, card, options[0]);
    }

    this.pendingChoice = {
      playerId,
      playedCard: card,
      options,
    };
    this.lastCapture = undefined;
    this.phase = 'choosing_capture';
    this.lastActionText = `${currentPlayer.nickname} sta scegliendo la presa con ${getCardFullNameIT(card)}...`;
    this.emitEffect('card_play', playerId);
    return { ok: true };
  }

  private stageDropPlay(playerId: string, card: Card): EngineActionResult {
    const actorName = this.getPlayerName(playerId);
    this.pendingPlay = {
      playerId,
      playedCard: card,
      capturedCards: [],
      isDrop: true,
      isSelfAce: false,
      isAceSweep: false,
      isScopa: false,
      denariCapturedCount: 0,
      capturedSettebello: false,
      capturedReBello: false,
    };
    this.lastCapture = undefined;
    this.phase = 'trick_resolve';
    this.lastScopaMoveSummary = `${actorName} ha giocato ${getCardFullNameIT(card)} (in tavola)`;
    this.lastActionText = `${actorName} cala ${getCardFullNameIT(card)}.`;
    this.emitEffect('card_play', playerId);
    return { ok: true, scheduleResolveMs: 1150 };
  }

  private stageCapturePlay(
    playerId: string,
    playedCard: Card,
    capturedCards: Card[]
  ): EngineActionResult {
    const actorName = this.getPlayerName(playerId);
    const remainingTableCount = this.tableCards.length - capturedCards.length;
    const isVeryLastCardOfRound =
      this.deck.length === 0 &&
      this.players.every((p) => (this.hands.get(p.id)?.length ?? 0) === 0);

    // Asso piglia tutto:
    // - su tavolo vuoto: l'Asso prende se stesso (non resta sul tavolo e NON è Scopa)
    // - con carte miste sul tavolo: raccoglie tutto senza fare Scopa gratuita (Scopa solo su singolo Asso)
    const isSelfAce = playedCard.rank === 1 && capturedCards.length === 0;
    const isAceSweep =
      playedCard.rank === 1 &&
      capturedCards.length > 0 &&
      !(capturedCards.length === 1 && capturedCards[0].rank === 1);

    const isScopa =
      remainingTableCount === 0 &&
      capturedCards.length > 0 &&
      !isVeryLastCardOfRound &&
      !isAceSweep &&
      !isSelfAce;

    const allWonCards = [playedCard, ...capturedCards];
    const denariCapturedCount = allWonCards.filter((c) => c.suit === 'denari').length;
    const capturedSettebello = allWonCards.some((c) => c.suit === 'denari' && c.rank === 7);
    const capturedReBello = allWonCards.some((c) => c.suit === 'denari' && c.rank === 10);

    this.pendingPlay = {
      playerId,
      playedCard,
      capturedCards,
      isDrop: false,
      isSelfAce,
      isAceSweep,
      isScopa,
      denariCapturedCount,
      capturedSettebello,
      capturedReBello,
    };
    this.lastCapture = {
      playerId,
      playedCard,
      capturedCards,
      isScopa,
    };
    this.phase = 'trick_resolve';

    const capturedNames = capturedCards.map(getCardFullNameIT).join(' + ');
    if (isScopa) {
      this.lastScopaMoveSummary = `${actorName} ha giocato ${getCardFullNameIT(playedCard)} e ha fatto SCOPA su ${capturedNames}!`;
      this.lastActionText = `SCOPA! ${actorName} prende ${capturedNames} con ${getCardFullNameIT(playedCard)}!`;
      this.emitEffect('scopa', playerId, `SCOPA di ${actorName}!`);
    } else if (isSelfAce) {
      this.lastScopaMoveSummary = `${actorName} ha giocato ${getCardFullNameIT(playedCard)} su tavolo vuoto (prende se stesso)`;
      this.lastActionText = `${actorName} gioca ${getCardFullNameIT(playedCard)} su tavolo vuoto: l'Asso prende se stesso.`;
      this.emitEffect('trick_win', playerId);
    } else if (isAceSweep) {
      this.lastScopaMoveSummary = `${actorName} ha giocato ${getCardFullNameIT(playedCard)} (Asso piglia tutto: ${capturedNames})`;
      this.lastActionText = `ASSO PIGLIA TUTTO! ${actorName} raccoglie tutto il tavolo con ${getCardFullNameIT(playedCard)}!`;
      this.emitEffect('trick_win', playerId);
    } else {
      this.lastScopaMoveSummary = `${actorName} ha giocato ${getCardFullNameIT(playedCard)} e ha preso ${capturedNames}`;
      this.lastActionText = `${actorName} prende ${capturedNames} con ${getCardFullNameIT(playedCard)}.`;
      this.emitEffect('trick_win', playerId);
    }

    const highlightPause =
      isScopa || playedCard.rank === 1 || denariCapturedCount > 0 ? 1400 : 1200;
    return { ok: true, scheduleResolveMs: highlightPause };
  }

  public resolvePendingTransition(): boolean {
    if (this.phase !== 'trick_resolve' || !this.pendingPlay) {
      return false;
    }

    const play = this.pendingPlay;
    this.pendingPlay = undefined;
    this.phase = 'playing';

    if (play.isDrop) {
      this.tableCards.push(play.playedCard);
      this.lastCapture = undefined;
    } else {
      const captureIds = new Set(play.capturedCards.map((c) => c.id));
      this.tableCards = this.tableCards.filter((c) => !captureIds.has(c.id));

      const scoreKey = this.getScoreKey(play.playerId, this.isTeamGame);
      const pile = this.captured.get(scoreKey) ?? [];
      pile.push(play.playedCard, ...play.capturedCards);
      this.captured.set(scoreKey, pile);
      this.lastCapturerKey = scoreKey;

      if (play.isScopa) {
        this.scopeCounts.set(scoreKey, (this.scopeCounts.get(scoreKey) ?? 0) + 1);
      }
    }

    this.advanceTurnOrDeal();
    return true;
  }

  private advanceTurnOrDeal(): void {
    const allHandsEmpty = this.players.every((p) => (this.hands.get(p.id)?.length ?? 0) === 0);

    if (allHandsEmpty) {
      if (this.deck.length > 0) {
        this.dealThreeEach();
        this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
        return;
      }

      if (this.tableCards.length > 0 && this.lastCapturerKey) {
        const pile = this.captured.get(this.lastCapturerKey) ?? [];
        pile.push(...this.tableCards);
        this.captured.set(this.lastCapturerKey, pile);
        this.tableCards = [];
      }

      this.finishRound();
      return;
    }

    this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
  }

  private computePrimiera(cards: Card[]): number {
    let total = 0;
    for (const suit of ITALIAN_SUITS) {
      const suitCards = cards.filter((c) => c.suit === suit);
      if (suitCards.length === 0) return 0;
      const best = Math.max(...suitCards.map((c) => PRIMIERA_VALUES[c.rank] ?? 0));
      total += best;
    }
    return total;
  }

  private finishRound(): void {
    const [k0, k1] = this.scoreKeys;
    const pile0 = this.captured.get(k0) ?? [];
    const pile1 = this.captured.get(k1) ?? [];

    const denari0 = pile0.filter((c) => c.suit === 'denari').length;
    const denari1 = pile1.filter((c) => c.suit === 'denari').length;

    const settebello0 = pile0.some((c) => c.suit === 'denari' && c.rank === 7);
    const settebello1 = pile1.some((c) => c.suit === 'denari' && c.rank === 7);

    const reBello0 = pile0.some((c) => c.suit === 'denari' && c.rank === 10);
    const reBello1 = pile1.some((c) => c.suit === 'denari' && c.rank === 10);

    const napoli0 = this.computeNapoli(pile0);
    const napoli1 = this.computeNapoli(pile1);

    const primiera0 = this.computePrimiera(pile0);
    const primiera1 = this.computePrimiera(pile1);

    const scope0 = this.scopeCounts.get(k0) ?? 0;
    const scope1 = this.scopeCounts.get(k1) ?? 0;

    const ptsCards0 = pile0.length > pile1.length ? 1 : 0;
    const ptsCards1 = pile1.length > pile0.length ? 1 : 0;
    const ptsDenari0 = denari0 > denari1 ? 1 : 0;
    const ptsDenari1 = denari1 > denari0 ? 1 : 0;
    const ptsSette0 = settebello0 ? 1 : 0;
    const ptsSette1 = settebello1 ? 1 : 0;
    const ptsReBello0 = reBello0 ? 1 : 0;
    const ptsReBello1 = reBello1 ? 1 : 0;
    const ptsNapoli0 = napoli0;
    const ptsNapoli1 = napoli1;
    const ptsPrim0 = primiera0 > primiera1 ? 1 : 0;
    const ptsPrim1 = primiera1 > primiera0 ? 1 : 0;

    const roundPts0 =
      ptsCards0 + ptsDenari0 + ptsSette0 + ptsReBello0 + ptsNapoli0 + ptsPrim0 + scope0;
    const roundPts1 =
      ptsCards1 + ptsDenari1 + ptsSette1 + ptsReBello1 + ptsNapoli1 + ptsPrim1 + scope1;

    const newTotal0 = (this.cumulativeScores.get(k0) ?? 0) + roundPts0;
    const newTotal1 = (this.cumulativeScores.get(k1) ?? 0) + roundPts1;
    this.cumulativeScores.set(k0, newTotal0);
    this.cumulativeScores.set(k1, newTotal1);

    this.roundBreakdown = [
      {
        key: k0,
        label: this.isTeamGame ? this.getTeamLabel(0) : this.getPlayerName(k0),
        cardsCount: pile0.length,
        denariCount: denari0,
        hasSettebello: settebello0,
        hasReBello: reBello0,
        napoliCount: napoli0,
        primieraScore: primiera0,
        scopeCount: scope0,
        pointsCards: ptsCards0,
        pointsDenari: ptsDenari0,
        pointsSettebello: ptsSette0,
        pointsReBello: ptsReBello0,
        pointsNapoli: ptsNapoli0,
        pointsPrimiera: ptsPrim0,
        pointsScope: scope0,
        totalRoundPoints: roundPts0,
        cumulativeScore: newTotal0,
      },
      {
        key: k1,
        label: this.isTeamGame ? this.getTeamLabel(1) : this.getPlayerName(k1),
        cardsCount: pile1.length,
        denariCount: denari1,
        hasSettebello: settebello1,
        hasReBello: reBello1,
        napoliCount: napoli1,
        primieraScore: primiera1,
        scopeCount: scope1,
        pointsCards: ptsCards1,
        pointsDenari: ptsDenari1,
        pointsSettebello: ptsSette1,
        pointsReBello: ptsReBello1,
        pointsNapoli: ptsNapoli1,
        pointsPrimiera: ptsPrim1,
        pointsScope: scope1,
        totalRoundPoints: roundPts1,
        cumulativeScore: newTotal1,
      },
    ];

    const someoneReachedTarget = newTotal0 >= this.targetScore || newTotal1 >= this.targetScore;
    if (someoneReachedTarget && newTotal0 !== newTotal1) {
      const winnerKey = newTotal0 > newTotal1 ? k0 : k1;
      this.phase = 'game_over';
      if (this.isTeamGame) {
        const teamIdx = winnerKey === 'team-0' ? 0 : 1;
        this.winnerIds = this.players.filter((p) => p.team === teamIdx).map((p) => p.id);
        this.winnerLabel = this.getTeamLabel(teamIdx);
      } else {
        this.winnerIds = [winnerKey];
        this.winnerLabel = this.getPlayerName(winnerKey);
      }
      this.lastActionText = `Partita finita! Vince ${this.winnerLabel} (${newTotal0} - ${newTotal1})!`;
      this.emitEffect('game_over', this.winnerIds[0], this.lastActionText);
    } else {
      this.phase = 'round_over';
      this.lastActionText = `Fine smazzata ${this.roundNumber}! Punteggio: ${newTotal0} - ${newTotal1}.`;
      this.emitEffect('round_over', undefined, this.lastActionText);
    }
  }

  public chooseMediumAction(playerId: string): GameAction | null {
    if (this.phase === 'choosing_capture' && this.pendingChoice?.playerId === playerId) {
      let bestIdx = 0;
      let bestScore = -1;
      this.pendingChoice.options.forEach((opt, idx) => {
        const score = opt.reduce((s, c) => {
          let val = 1;
          if (c.suit === 'denari') val += 4;
          if (c.suit === 'denari' && (c.rank === 1 || c.rank === 2 || c.rank === 3)) val += 14;
          if (c.suit === 'denari' && c.rank === 7) val += 20;
          if (c.suit === 'denari' && c.rank === 10) val += 20;
          if (c.rank === 7) val += 5;
          if (c.rank === 6) val += 2;
          return s + val;
        }, 0);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      });
      return { type: 'CHOOSE_CAPTURE', optionIndex: bestIdx };
    }

    if (this.phase !== 'playing') return null;
    const current = this.players[this.currentTurnIndex];
    if (!current || current.id !== playerId) return null;
    const hand = this.hands.get(playerId) ?? [];
    if (hand.length === 0) return null;

    let bestCard = hand[0];
    let bestHeuristic = -999;

    for (const card of hand) {
      const options = this.findCaptureOptions(card, this.tableCards);
      let h = 0;
      if (options.length > 0) {
        for (const opt of options) {
          const isSelfAce = card.rank === 1 && opt.length === 0;
          const isAceSweep =
            card.rank === 1 && opt.length > 0 && !(opt.length === 1 && opt[0].rank === 1);
          const scoresScopa =
            !isSelfAce && !isAceSweep && opt.length > 0 && opt.length === this.tableCards.length;

          let optH = isSelfAce ? 18 : 22 + opt.length * 4;
          if (scoresScopa) optH += 100;
          if (opt.some((c) => c.suit === 'denari' && c.rank === 7)) optH += 55;
          if (opt.some((c) => c.suit === 'denari' && c.rank === 10)) optH += 55;
          if (opt.some((c) => c.suit === 'denari' && c.rank <= 3)) optH += 24;
          if (card.suit === 'denari' && card.rank === 7) optH += 45;
          if (card.suit === 'denari' && card.rank === 10) optH += 45;
          if (card.suit === 'denari' && card.rank <= 3) optH += 22;
          if (card.suit === 'denari') optH += 7;
          if (card.rank === 7) optH += 6;
          optH += opt.filter((c) => c.suit === 'denari').length * 7;
          optH += opt.filter((c) => c.rank === 7).length * 6;
          const remainingSum =
            this.tableCards.reduce((s, tc) => s + tc.rank, 0) -
            opt.reduce((s, c) => s + c.rank, 0);
          if (remainingSum > 0 && remainingSum <= 10) optH -= 8;
          if (optH > h) h = optH;
        }
      } else {
        const nextSum = this.tableCards.reduce((s, tc) => s + tc.rank, 0) + card.rank;
        h = -card.rank;
        if (card.suit === 'denari' && card.rank === 7) h -= 45;
        if (card.suit === 'denari' && card.rank === 10) h -= 45;
        if (card.suit === 'denari' && card.rank <= 3) h -= 22;
        if (card.suit === 'denari') h -= 12;
        if (card.rank === 7) h -= 18;
        if (nextSum <= 10) h -= 14;
      }
      if (h > bestHeuristic) {
        bestHeuristic = h;
        bestCard = card;
      }
    }

    return { type: 'PLAY_CARD', cardId: bestCard.id };
  }

  public getClientView(playerId: string): GameClientView {
    const myHand = this.hands.get(playerId) ?? [];
    const currentPlayerId =
      this.phase === 'playing'
        ? this.players[this.currentTurnIndex]?.id ?? null
        : this.phase === 'choosing_capture'
          ? this.pendingChoice?.playerId ?? null
          : this.phase === 'trick_resolve'
            ? this.pendingPlay?.playerId ?? null
            : null;

    const handCounts: Record<string, number> = {};
    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
    }

    const scores: Record<string, number> = {};
    const capturedCounts: Record<string, number> = {};
    const scopaCounts: Record<string, number> = {};
    for (const key of this.scoreKeys) {
      scores[key] = this.cumulativeScores.get(key) ?? 0;
      capturedCounts[key] = this.captured.get(key)?.length ?? 0;
      scopaCounts[key] = this.scopeCounts.get(key) ?? 0;
    }

    return {
      gameType: 'scopa',
      phase: this.phase,
      currentTurnPlayerId: currentPlayerId,
      deckCount: this.deck.length,
      trumpCard: null,
      trumpSuit: null,
      myHand: [...myHand],
      playableCardIds:
        this.phase === 'playing' && currentPlayerId === playerId
          ? myHand.map((c) => c.id)
          : [],
      handCounts,
      scores,
      isTeamGame: this.isTeamGame,
      roundNumber: this.roundNumber,
      lastActionText: this.lastActionText,
      lastEventEffect: this.lastEventEffect,
      winnerIds: this.winnerIds,
      winnerLabel: this.winnerLabel,
      specific: {
        scopaTableCards: [...this.tableCards],
        capturedCounts,
        scopaCounts,
        scopaTargetScore: this.targetScore,
        scopaActivePlay: this.pendingPlay
          ? {
              ...this.pendingPlay,
              playedCard: { ...this.pendingPlay.playedCard },
              capturedCards: this.pendingPlay.capturedCards.map((c) => ({ ...c })),
            }
          : undefined,
        lastScopaMoveSummary: this.lastScopaMoveSummary,
        lastScopaCapture: this.lastCapture,
        pendingCaptureChoices:
          this.pendingChoice && this.pendingChoice.playerId === playerId
            ? {
                playedCard: this.pendingChoice.playedCard,
                options: this.pendingChoice.options,
              }
            : undefined,
        scopaBreakdown: this.roundBreakdown.length > 0 ? this.roundBreakdown : undefined,
      },
    };
  }
}
