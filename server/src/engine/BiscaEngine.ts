import {
  BiscaRoundResult,
  Card,
  createDeck,
  GameAction,
  GameClientView,
  GameVariants,
  getCardFullNameIT,
  Player,
  shuffleDeck,
  Suit,
  TrickCard,
} from '@bisca/shared';
import { BaseGameEngine, EngineActionResult } from './BaseGameEngine';

// Italian card strength order (consistent with Briscola)
const BISCA_STRENGTH: Record<number, number> = {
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

export class BiscaEngine extends BaseGameEngine {
  private roundCardCounts: number[] = [];
  private roundIndex = 0;
  private dealerIndex = 0;
  private currentTurnIndex = 0;
  private deck: Card[] = [];
  private hands: Map<string, Card[]> = new Map();
  private trumpCard: Card | null = null;
  private trumpSuit: Suit | null = null;
  private bids: Map<string, number | null> = new Map();
  private tricksWon: Map<string, number> = new Map();
  private scores: Map<string, number> = new Map();
  private tableCards: TrickCard[] = [];
  private lastTrick?: { cards: TrickCard[]; winnerId: string };
  private pendingTrickWinnerId: string | null = null;
  private roundHistory: BiscaRoundResult[] = [];

  constructor(players: Player[], variants: GameVariants) {
    super('bisca', players, variants);
  }

  public start(): void {
    const maxPossible = Math.floor(39 / this.players.length);
    const requestedMax = this.variants.biscaMaxCards ?? 7;
    const peak = Math.max(2, Math.min(requestedMax, maxPossible));
    const pattern = this.variants.biscaPattern ?? 'up-down';

    this.roundCardCounts = [];
    for (let k = 1; k <= peak; k++) {
      this.roundCardCounts.push(k);
    }
    if (pattern === 'up-down') {
      for (let k = peak - 1; k >= 1; k--) {
        this.roundCardCounts.push(k);
      }
    }

    this.scores.clear();
    for (const p of this.players) {
      this.scores.set(p.id, 0);
    }

    this.roundIndex = 0;
    this.roundNumber = 1;
    this.dealerIndex = this.players.length - 1;
    this.roundHistory = [];
    this.winnerIds = [];
    this.winnerLabel = undefined;

    this.startRound();
  }

  private get cardsThisRound(): number {
    return this.roundCardCounts[this.roundIndex] ?? 1;
  }

  private startRound(): void {
    const k = this.cardsThisRound;
    this.deck = shuffleDeck(createDeck('italian40'));
    this.hands.clear();
    this.bids.clear();
    this.tricksWon.clear();
    this.tableCards = [];
    this.lastTrick = undefined;
    this.pendingTrickWinnerId = null;

    for (const p of this.players) {
      this.hands.set(p.id, this.deck.splice(0, k));
      this.bids.set(p.id, null);
      this.tricksWon.set(p.id, 0);
    }

    // Reveal trump from remaining deck
    const revealed = this.deck.shift() ?? null;
    this.trumpCard = revealed;
    this.trumpSuit = revealed?.suit ?? null;

    // Bidding starts left of dealer
    this.currentTurnIndex = (this.dealerIndex + 1) % this.players.length;
    this.phase = 'bidding';
    const trumpDesc = revealed ? `Briscola: ${getCardFullNameIT(revealed)}. ` : 'Senza briscola. ';
    this.lastActionText = `Mano ${this.roundIndex + 1}/${this.roundCardCounts.length} (${k} ${k === 1 ? 'carta' : 'carte'}). ${trumpDesc}${this.players[this.currentTurnIndex].nickname} dichiara le prese.`;
    this.emitEffect('card_play', undefined, this.lastActionText);
  }

  /**
   * Classic Oh Hell / Bisca "Hook" rule:
   * The last bidder (dealer) cannot bid a number that makes total bids === cardsThisRound.
   */
  public getForbiddenBid(playerId: string): number | null {
    if (this.phase !== 'bidding') return null;
    const dealer = this.players[this.dealerIndex];
    if (dealer.id !== playerId) return null;

    let placedCount = 0;
    let sum = 0;
    for (const p of this.players) {
      const b = this.bids.get(p.id);
      if (b !== null && b !== undefined) {
        placedCount += 1;
        sum += b;
      }
    }
    if (placedCount !== this.players.length - 1) return null;

    const forbidden = this.cardsThisRound - sum;
    return forbidden >= 0 && forbidden <= this.cardsThisRound ? forbidden : null;
  }

  private getLegalCardIds(playerId: string): string[] {
    const hand = this.hands.get(playerId) ?? [];
    if (this.tableCards.length === 0) {
      return hand.map((c) => c.id);
    }
    const leadSuit = this.tableCards[0].card.suit;
    const matching = hand.filter((c) => c.suit === leadSuit);
    if (matching.length > 0) {
      return matching.map((c) => c.id);
    }
    return hand.map((c) => c.id);
  }

  public handleAction(playerId: string, action: GameAction): EngineActionResult {
    if (action.type === 'NEXT_ROUND') {
      if (this.phase !== 'round_over') {
        return { ok: false, error: 'La mano non è ancora conclusa.' };
      }
      this.roundIndex += 1;
      this.roundNumber = this.roundIndex + 1;
      this.dealerIndex = (this.dealerIndex + 1) % this.players.length;
      this.startRound();
      return { ok: true };
    }

    if (action.type === 'BISCA_BID') {
      if (this.phase !== 'bidding') {
        return { ok: false, error: 'La fase di dichiarazione è chiusa.' };
      }
      const current = this.players[this.currentTurnIndex];
      if (current.id !== playerId) {
        return { ok: false, error: 'Non è il tuo turno di dichiarare.' };
      }
      const bid = Math.floor(action.bid);
      if (bid < 0 || bid > this.cardsThisRound) {
        return { ok: false, error: `Dichiarazione non valida (0 - ${this.cardsThisRound}).` };
      }
      const forbidden = this.getForbiddenBid(playerId);
      if (forbidden !== null && bid === forbidden) {
        return {
          ok: false,
          error: `Come mazziere non puoi chiamare ${forbidden} (la somma non può fare ${this.cardsThisRound}).`,
        };
      }

      this.bids.set(playerId, bid);
      this.emitEffect('bid', playerId);

      const allBid = this.players.every((p) => this.bids.get(p.id) !== null);
      if (allBid) {
        this.phase = 'playing';
        this.currentTurnIndex = (this.dealerIndex + 1) % this.players.length;
        this.lastActionText = `${current.nickname} chiama ${bid}. Si gioca! Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
      } else {
        this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
        this.lastActionText = `${current.nickname} chiama ${bid}. Tocca a ${this.players[this.currentTurnIndex].nickname} dichiarare.`;
      }
      return { ok: true };
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida per Bisca.' };
    }

    if (this.phase !== 'playing') {
      return { ok: false, error: 'Attendi che finiscano le dichiarazioni o la presa.' };
    }

    const current = this.players[this.currentTurnIndex];
    if (current.id !== playerId) {
      return { ok: false, error: 'Non è il tuo turno.' };
    }

    const legalIds = this.getLegalCardIds(playerId);
    if (!legalIds.includes(action.cardId)) {
      return { ok: false, error: 'Devi rispondere al seme di mano!' };
    }

    const hand = this.hands.get(playerId) ?? [];
    const card = this.removeCardFromHand(hand, action.cardId);
    if (!card) {
      return { ok: false, error: 'Carta non presente in mano.' };
    }

    this.tableCards.push({ playerId, card });
    this.lastActionText = `${current.nickname} gioca ${getCardFullNameIT(card)}.`;
    this.emitEffect('card_play', playerId);

    if (this.tableCards.length === this.players.length) {
      const winnerId = this.determineTrickWinner(this.tableCards);
      this.pendingTrickWinnerId = winnerId;
      this.phase = 'trick_resolve';
      this.lastActionText = `${this.getPlayerName(winnerId)} fa la presa!`;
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

    this.tricksWon.set(winnerId, (this.tricksWon.get(winnerId) ?? 0) + 1);
    this.lastTrick = {
      cards: [...this.tableCards],
      winnerId,
    };
    this.tableCards = [];
    this.pendingTrickWinnerId = null;
    this.emitEffect('trick_win', winnerId);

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
      const chal = trick[i];
      const bestTrump = this.trumpSuit !== null && best.card.suit === this.trumpSuit;
      const chalTrump = this.trumpSuit !== null && chal.card.suit === this.trumpSuit;

      if (chalTrump && !bestTrump) {
        best = chal;
      } else if (chalTrump === bestTrump && chal.card.suit === best.card.suit) {
        if (BISCA_STRENGTH[chal.card.rank] > BISCA_STRENGTH[best.card.rank]) {
          best = chal;
        }
      } else if (!bestTrump && !chalTrump && chal.card.suit === leadSuit && best.card.suit !== leadSuit) {
        best = chal;
      }
    }
    return best.playerId;
  }

  private finishRound(): void {
    const results: BiscaRoundResult['results'] = {};

    for (const p of this.players) {
      const bid = this.bids.get(p.id) ?? 0;
      const tricks = this.tricksWon.get(p.id) ?? 0;
      const delta = bid === tricks ? 10 + 2 * bid : -2 * Math.abs(bid - tricks);
      const totalAfter = (this.scores.get(p.id) ?? 0) + delta;
      this.scores.set(p.id, totalAfter);
      results[p.id] = { bid, tricks, delta, totalAfter };
    }

    this.roundHistory.push({
      round: this.roundIndex + 1,
      cards: this.cardsThisRound,
      results,
    });

    if (this.roundIndex >= this.roundCardCounts.length - 1) {
      this.phase = 'game_over';
      let maxScore = -Infinity;
      for (const p of this.players) {
        const s = this.scores.get(p.id) ?? 0;
        if (s > maxScore) maxScore = s;
      }
      this.winnerIds = this.players
        .filter((p) => (this.scores.get(p.id) ?? 0) === maxScore)
        .map((p) => p.id);
      this.winnerLabel = this.winnerIds.map((id) => this.getPlayerName(id)).join(' & ');
      this.lastActionText = `Bisca conclusa! Vince ${this.winnerLabel} con ${maxScore} punti!`;
      this.emitEffect('game_over', this.winnerIds[0], this.lastActionText);
    } else {
      this.phase = 'round_over';
      this.lastActionText = `Fine mano ${this.roundIndex + 1}/${this.roundCardCounts.length}! Pronto per la prossima mano.`;
      this.emitEffect('round_over', undefined, this.lastActionText);
    }
  }

  public chooseBotAction(playerId: string): GameAction | null {
    const current = this.players[this.currentTurnIndex];
    if (!current || current.id !== playerId) return null;

    if (this.phase === 'bidding') {
      const hand = this.hands.get(playerId) ?? [];
      // Estimate tricks from trumps and high cards (Asso, 3, Re)
      let estimate = 0;
      for (const c of hand) {
        if (c.suit === this.trumpSuit && BISCA_STRENGTH[c.rank] >= 6) estimate += 1;
        else if (c.suit === this.trumpSuit) estimate += 0.5;
        else if (c.rank === 1 || c.rank === 3) estimate += 0.6;
      }
      let bid = Math.min(this.cardsThisRound, Math.round(estimate));
      const forbidden = this.getForbiddenBid(playerId);
      if (forbidden !== null && bid === forbidden) {
        bid = bid > 0 ? bid - 1 : Math.min(this.cardsThisRound, bid + 1);
      }
      return { type: 'BISCA_BID', bid };
    }

    if (this.phase === 'playing') {
      const hand = this.hands.get(playerId) ?? [];
      const legalIds = new Set(this.getLegalCardIds(playerId));
      const legalCards = hand.filter((c) => legalIds.has(c.id));
      if (legalCards.length === 0) return null;

      const wantMore = (this.tricksWon.get(playerId) ?? 0) < (this.bids.get(playerId) ?? 0);
      legalCards.sort((a, b) => {
        const aScore = (a.suit === this.trumpSuit ? 20 : 0) + BISCA_STRENGTH[a.rank];
        const bScore = (b.suit === this.trumpSuit ? 20 : 0) + BISCA_STRENGTH[b.rank];
        return wantMore ? bScore - aScore : aScore - bScore;
      });
      return { type: 'PLAY_CARD', cardId: legalCards[0].id };
    }

    return null;
  }

  public getClientView(playerId: string): GameClientView {
    const myHand = this.hands.get(playerId) ?? [];
    const currentPlayerId =
      this.phase === 'playing' || this.phase === 'bidding'
        ? this.players[this.currentTurnIndex]?.id ?? null
        : null;

    const handCounts: Record<string, number> = {};
    const scores: Record<string, number> = {};
    const bidsObj: Record<string, number | null> = {};
    const tricksObj: Record<string, number> = {};

    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
      scores[p.id] = this.scores.get(p.id) ?? 0;
      bidsObj[p.id] = this.bids.get(p.id) ?? null;
      tricksObj[p.id] = this.tricksWon.get(p.id) ?? 0;
    }

    return {
      gameType: 'bisca',
      phase: this.phase,
      currentTurnPlayerId: currentPlayerId,
      deckCount: this.deck.length,
      trumpCard: this.trumpCard,
      trumpSuit: this.trumpSuit,
      myHand: [...myHand],
      playableCardIds:
        this.phase === 'playing' && currentPlayerId === playerId
          ? this.getLegalCardIds(playerId)
          : [],
      handCounts,
      scores,
      isTeamGame: false,
      roundNumber: this.roundIndex + 1,
      lastActionText: this.lastActionText,
      lastEventEffect: this.lastEventEffect,
      winnerIds: this.winnerIds,
      winnerLabel: this.winnerLabel,
      specific: {
        tableCards: [...this.tableCards],
        lastTrick: this.lastTrick,
        bisca: {
          cardsThisRound: this.cardsThisRound,
          roundIndex: this.roundIndex,
          totalRounds: this.roundCardCounts.length,
          dealerId: this.players[this.dealerIndex].id,
          bids: bidsObj,
          tricksWon: tricksObj,
          forbiddenBid: this.getForbiddenBid(playerId),
          roundHistory: [...this.roundHistory],
        },
      },
    };
  }
}
