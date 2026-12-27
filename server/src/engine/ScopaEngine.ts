import {
  Card,
  createDeck,
  GameAction,
  GameClientView,
  GameVariants,
  getCardFullNameIT,
  ITALIAN_SUITS,
  Player,
  ScopaTeamBreakdown,
  shuffleDeck,
} from '@bisca/shared';
import { BaseGameEngine, EngineActionResult } from './BaseGameEngine';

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
  private captured: Map<string, Card[]> = new Map(); // scoreKey -> cards
  private scopeCounts: Map<string, number> = new Map(); // scoreKey -> scope this round
  private cumulativeScores: Map<string, number> = new Map(); // scoreKey -> total match score
  private currentTurnIndex = 0;
  private dealerIndex = 0;
  private lastCapturerKey: string | null = null;
  private lastCapture?: {
    playerId: string;
    playedCard: Card;
    capturedCards: Card[];
    isScopa: boolean;
  };
  private pendingChoice?: {
    playerId: string;
    playedCard: Card;
    options: Card[][];
  };
  private roundBreakdown: ScopaTeamBreakdown[] = [];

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
    // Official rule: re-deal if initial 4 table cards contain 3 or 4 Kings (rank 10)
    let deck: Card[] = [];
    let initialTable: Card[] = [];
    do {
      deck = shuffleDeck(createDeck('italian40'));
      initialTable = deck.splice(0, 4);
    } while (initialTable.filter((c) => c.rank === 10).length >= 3);

    this.deck = deck;
    this.tableCards = initialTable;
    this.hands.clear();
    this.captured.clear();
    this.scopeCounts.clear();
    this.lastCapturerKey = null;
    this.lastCapture = undefined;
    this.pendingChoice = undefined;
    this.roundBreakdown = [];
    this.winnerIds = [];
    this.winnerLabel = undefined;

    for (const key of this.scoreKeys) {
      this.captured.set(key, []);
      this.scopeCounts.set(key, 0);
    }

    this.dealThreeEach();
    this.currentTurnIndex = (this.dealerIndex + 1) % this.players.length;
    this.phase = 'playing';
    this.lastActionText = `Nuova smazzata di Scopa! Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
    this.emitEffect('card_play', undefined, this.lastActionText);
  }

  private dealThreeEach(): void {
    for (const player of this.players) {
      const dealt = this.deck.splice(0, 3);
      this.hands.set(player.id, dealt);
    }
  }

  /**
   * Computes legal Scopa capture options for a played card against the table.
   * Official Italian Scopa rule: if one or more single cards match the exact rank,
   * you MUST capture a single matching card (cannot take a multi-card sum instead).
   * Otherwise, any subset of table cards whose ranks sum to card.rank is valid.
   */
  public findCaptureOptions(playedCard: Card, table: Card[]): Card[][] {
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
      this.phase = 'playing';
      this.executeCapture(playerId, playedCard, chosen);
      this.advanceTurnOrDeal();
      return { ok: true };
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida per Scopa.' };
    }

    if (this.phase !== 'playing') {
      return { ok: false, error: 'Attendi la risoluzione della scelta.' };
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

    const options = this.findCaptureOptions(card, this.tableCards);

    if (options.length === 0) {
      // Drop card onto table
      this.tableCards.push(card);
      this.lastCapture = undefined;
      this.lastActionText = `${currentPlayer.nickname} cala ${getCardFullNameIT(card)}.`;
      this.emitEffect('card_play', playerId);
      this.advanceTurnOrDeal();
      return { ok: true };
    }

    if (options.length === 1) {
      this.executeCapture(playerId, card, options[0]);
      this.advanceTurnOrDeal();
      return { ok: true };
    }

    // Multiple capture combinations -> pause and ask player to pick
    this.pendingChoice = {
      playerId,
      playedCard: card,
      options,
    };
    this.phase = 'choosing_capture';
    this.lastActionText = `${currentPlayer.nickname} sta scegliendo la presa con ${getCardFullNameIT(card)}...`;
    return { ok: true };
  }

  private executeCapture(playerId: string, playedCard: Card, capturedCards: Card[]): void {
    const captureIds = new Set(capturedCards.map((c) => c.id));
    this.tableCards = this.tableCards.filter((c) => !captureIds.has(c.id));

    const scoreKey = this.getScoreKey(playerId, this.isTeamGame);
    const pile = this.captured.get(scoreKey) ?? [];
    pile.push(playedCard, ...capturedCards);
    this.captured.set(scoreKey, pile);
    this.lastCapturerKey = scoreKey;

    const isVeryLastCardOfRound =
      this.deck.length === 0 &&
      this.players.every((p) => (this.hands.get(p.id)?.length ?? 0) === 0);

    const isScopa = this.tableCards.length === 0 && !isVeryLastCardOfRound;
    if (isScopa) {
      this.scopeCounts.set(scoreKey, (this.scopeCounts.get(scoreKey) ?? 0) + 1);
    }

    this.lastCapture = {
      playerId,
      playedCard,
      capturedCards,
      isScopa,
    };

    const capturedNames = capturedCards.map(getCardFullNameIT).join(' + ');
    if (isScopa) {
      this.lastActionText = `SCOPA! ${this.getPlayerName(playerId)} prende ${capturedNames} con ${getCardFullNameIT(playedCard)}!`;
      this.emitEffect('scopa', playerId, `SCOPA di ${this.getPlayerName(playerId)}!`);
    } else {
      this.lastActionText = `${this.getPlayerName(playerId)} prende ${capturedNames} con ${getCardFullNameIT(playedCard)}.`;
      this.emitEffect('trick_win', playerId);
    }
  }

  private advanceTurnOrDeal(): void {
    const allHandsEmpty = this.players.every((p) => (this.hands.get(p.id)?.length ?? 0) === 0);

    if (allHandsEmpty) {
      if (this.deck.length > 0) {
        this.dealThreeEach();
        this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
        return;
      }

      // End of round: remaining table cards go to last capturer (no Scopa)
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
      if (suitCards.length === 0) return 0; // Must have at least 1 card of every suit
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

    const ptsPrim0 = primiera0 > primiera1 ? 1 : 0;
    const ptsPrim1 = primiera1 > primiera0 ? 1 : 0;

    const roundPts0 = ptsCards0 + ptsDenari0 + ptsSette0 + ptsPrim0 + scope0;
    const roundPts1 = ptsCards1 + ptsDenari1 + ptsSette1 + ptsPrim1 + scope1;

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
        primieraScore: primiera0,
        scopeCount: scope0,
        pointsCards: ptsCards0,
        pointsDenari: ptsDenari0,
        pointsSettebello: ptsSette0,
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
        primieraScore: primiera1,
        scopeCount: scope1,
        pointsCards: ptsCards1,
        pointsDenari: ptsDenari1,
        pointsSettebello: ptsSette1,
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

  public chooseBotAction(playerId: string): GameAction | null {
    if (this.phase === 'choosing_capture' && this.pendingChoice?.playerId === playerId) {
      // Pick option with Settebello, Denari, or most cards
      let bestIdx = 0;
      let bestScore = -1;
      this.pendingChoice.options.forEach((opt, idx) => {
        const score = opt.reduce((s, c) => {
          let val = 1;
          if (c.suit === 'denari') val += 3;
          if (c.suit === 'denari' && c.rank === 7) val += 15;
          if (c.rank === 7) val += 4;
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
    if (current.id !== playerId) return null;
    const hand = this.hands.get(playerId) ?? [];
    if (hand.length === 0) return null;

    // Prefer Scopa > Settebello capture > Denari capture > any capture > lowest non-denari card
    let bestCard = hand[0];
    let bestHeuristic = -999;

    for (const card of hand) {
      const options = this.findCaptureOptions(card, this.tableCards);
      let h = 0;
      if (options.length > 0) {
        const bestOpt = options[0];
        h += 20 + bestOpt.length * 3;
        if (bestOpt.length === this.tableCards.length) h += 100; // Scopa!
        if (bestOpt.some((c) => c.suit === 'denari' && c.rank === 7)) h += 50;
        if (card.suit === 'denari') h += 5;
        h += bestOpt.filter((c) => c.suit === 'denari').length * 6;
      } else {
        // Avoid dropping 7 or Denari
        h = -card.rank;
        if (card.suit === 'denari') h -= 10;
        if (card.rank === 7) h -= 15;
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
