import {
  BiscaAssoDenariRule,
  BiscaRoundResult,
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

// Gerarchia fissa dei semi in Bisca Trevigiana: Denari > Spade > Coppe > Bastoni
const BISCA_SUIT_POWER: Record<string, number> = {
  denari: 4,
  spade: 3,
  coppe: 2,
  bastoni: 1,
};

// Ordine di forza interno al seme (Asso > 3 > Re > Cavallo > Fante > 7..2)
const BISCA_RANK_POWER: Record<number, number> = {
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

export function isAssoDiDenari(card: Card): boolean {
  return card.suit === 'denari' && card.rank === 1;
}

export function getBiscaCardPower(
  card: Card,
  assoChoice: BiscaAssoDenariRule = 'highest'
): number {
  if (isAssoDiDenari(card)) {
    return assoChoice === 'highest' ? 999 : -1;
  }
  const suitPwr = BISCA_SUIT_POWER[card.suit] ?? 0;
  const rankPwr = BISCA_RANK_POWER[card.rank] ?? 0;
  return suitPwr * 20 + rankPwr;
}

/**
 * Determines trick winner in authentic Trevigiana Bisca:
 * Fixed suit hierarchy Denari > Spade > Coppe > Bastoni (no random trump, no follow-suit needed).
 * Asso di Denari takes the value ('highest' or 'lowest') chosen on the spot by whoever plays it.
 */
export function determineBiscaTrickWinner(
  trick: TrickCard[],
  assoChoice: BiscaAssoDenariRule = 'highest'
): string {
  if (trick.length === 0) return '';
  let best = trick[0];
  let bestPower = getBiscaCardPower(best.card, assoChoice);

  for (let i = 1; i < trick.length; i++) {
    const chal = trick[i];
    const pwr = getBiscaCardPower(chal.card, assoChoice);
    if (pwr > bestPower) {
      best = chal;
      bestPower = pwr;
    }
  }
  return best.playerId;
}

export class BiscaEngine extends BaseGameEngine {
  private roundCycle: number[] = [];
  private roundIndex = 0;
  private dealerIndex = 0;
  private currentTurnIndex = 0;
  private deck: Card[] = [];
  private hands: Map<string, Card[]> = new Map();
  private bids: Map<string, number | null> = new Map();
  private tricksWon: Map<string, number> = new Map();
  private lives: Map<string, number> = new Map();
  private eliminatedIds: Set<string> = new Set();
  private tableCards: TrickCard[] = [];
  private currentTrickAssoChoice: BiscaAssoDenariRule | null = null;
  private pendingAssoChoicePlayerId: string | null = null;
  private lastTrick?: { cards: TrickCard[]; winnerId: string };
  private pendingTrickWinnerId: string | null = null;
  private roundHistory: BiscaRoundResult[] = [];
  private seenPlayedCards: Set<string> = new Set();

  constructor(players: Player[], variants: GameVariants) {
    super('bisca', players, variants);
  }

  private getActivePlayers(): Player[] {
    return this.players.filter((p) => !this.eliminatedIds.has(p.id));
  }

  private get cardsThisRound(): number {
    if (this.roundCycle.length === 0) return 1;
    const raw = this.roundCycle[this.roundIndex % this.roundCycle.length];
    const activeCount = Math.max(2, this.getActivePlayers().length);
    return Math.min(raw, Math.floor(40 / activeCount));
  }

  public start(): void {
    const maxPossible = Math.floor(40 / this.players.length);
    const requestedMax = this.variants.biscaMaxCards ?? 5;
    const peak = Math.max(2, Math.min(requestedMax, maxPossible));
    const pattern = this.variants.biscaPattern ?? 'up-down';

    // Progressione Bisca: parte direttamente da 5 carte (5 -> 4 -> 3 -> 2 -> 1),
    // poi risale se restano più giocatori con vite (2 -> 3 -> 4 -> 5 -> ...)
    this.roundCycle = [];
    if (pattern === 'up-only') {
      for (let k = peak; k >= 1; k--) this.roundCycle.push(k);
    } else {
      for (let k = peak; k >= 1; k--) this.roundCycle.push(k);
      for (let k = 2; k <= peak - 1; k++) this.roundCycle.push(k);
    }

    this.lives.clear();
    this.eliminatedIds.clear();
    for (const p of this.players) {
      this.lives.set(p.id, 3);
    }

    this.roundIndex = 0;
    this.roundNumber = 1;
    this.dealerIndex = this.players.length - 1;
    this.roundHistory = [];
    this.winnerIds = [];
    this.winnerLabel = undefined;

    this.startRound();
  }

  private findNextActiveIndex(fromIdx: number): number {
    for (let offset = 1; offset <= this.players.length; offset++) {
      const idx = (fromIdx + offset) % this.players.length;
      if (!this.eliminatedIds.has(this.players[idx].id)) return idx;
    }
    return fromIdx;
  }

  private getActiveDealerIndex(): number {
    if (!this.eliminatedIds.has(this.players[this.dealerIndex]?.id)) {
      return this.dealerIndex;
    }
    return this.findNextActiveIndex(this.dealerIndex);
  }

  private startRound(): void {
    const k = this.cardsThisRound;
    this.deck = shuffleDeck(createDeck('italian40'));
    this.hands.clear();
    this.bids.clear();
    this.tricksWon.clear();
    this.tableCards = [];
    this.currentTrickAssoChoice = null;
    this.pendingAssoChoicePlayerId = null;
    this.lastTrick = undefined;
    this.pendingTrickWinnerId = null;
    this.seenPlayedCards.clear();

    for (const p of this.players) {
      if (this.eliminatedIds.has(p.id)) {
        this.hands.set(p.id, []);
        this.bids.set(p.id, null);
        this.tricksWon.set(p.id, 0);
      } else {
        this.hands.set(p.id, this.deck.splice(0, k));
        this.bids.set(p.id, null);
        this.tricksWon.set(p.id, 0);
      }
    }

    const activeDealerIdx = this.getActiveDealerIndex();
    this.dealerIndex = activeDealerIdx;
    this.currentTurnIndex = this.findNextActiveIndex(activeDealerIdx);
    this.phase = 'bidding';

    const blindNote =
      k === 1
        ? ' Mano al buio: vedi solo le carte degli altri!'
        : ' Semi: Denari > Spade > Coppe > Bastoni.';
    this.lastActionText = `Mano ${this.roundNumber} (${k} ${k === 1 ? 'carta' : 'carte'}).${blindNote}`;
    this.emitEffect('card_play', undefined, this.lastActionText);
  }

  public getForbiddenBid(playerId: string): number | null {
    if (this.phase !== 'bidding') return null;
    const active = this.getActivePlayers();
    const dealer = this.players[this.getActiveDealerIndex()];
    if (!dealer || dealer.id !== playerId) return null;

    let placedCount = 0;
    let sum = 0;
    for (const p of active) {
      const b = this.bids.get(p.id);
      if (b !== null && b !== undefined) {
        placedCount += 1;
        sum += b;
      }
    }
    if (placedCount !== active.length - 1) return null;

    const forbidden = this.cardsThisRound - sum;
    return forbidden >= 0 && forbidden <= this.cardsThisRound ? forbidden : null;
  }

  public getLegalActions(playerId: string): GameAction[] {
    if (this.eliminatedIds.has(playerId)) return [];

    if (this.phase === 'choosing_asso') {
      if (this.pendingAssoChoicePlayerId !== playerId) return [];
      return [
        { type: 'BISCA_CHOOSE_ASSO', value: 'highest' },
        { type: 'BISCA_CHOOSE_ASSO', value: 'lowest' },
      ];
    }

    const current = this.players[this.currentTurnIndex];
    if (!current || current.id !== playerId) return [];

    if (this.phase === 'bidding') {
      const forbidden = this.getForbiddenBid(playerId);
      const actions: GameAction[] = [];
      for (let bid = 0; bid <= this.cardsThisRound; bid++) {
        if (forbidden !== null && bid === forbidden) continue;
        actions.push({ type: 'BISCA_BID', bid });
      }
      return actions;
    }

    if (this.phase === 'playing') {
      const hand = this.hands.get(playerId) ?? [];
      const actions: GameAction[] = [];
      for (const c of hand) {
        if (isAssoDiDenari(c)) {
          actions.push({ type: 'PLAY_CARD', cardId: c.id, assoValue: 'highest' });
          actions.push({ type: 'PLAY_CARD', cardId: c.id, assoValue: 'lowest' });
        } else {
          actions.push({ type: 'PLAY_CARD', cardId: c.id });
        }
      }
      return actions;
    }

    return [];
  }

  public getObservation(playerId: string): BotObservation {
    const isBlind = this.cardsThisRound === 1;
    const myHand = isBlind ? [] : [...(this.hands.get(playerId) ?? [])];
    const handCounts: Record<string, number> = {};
    const knownOpponentCards: Record<string, Card[]> = {};

    for (const p of this.players) {
      const h = this.hands.get(p.id) ?? [];
      handCounts[p.id] = h.length;
      // On 1-card blind round, opponents' cards ARE visible while our own card is hidden!
      if (isBlind && p.id !== playerId && h.length > 0) {
        knownOpponentCards[p.id] = h.map((c) => ({ ...c }));
      }
    }

    const seen = new Set<string>(this.seenPlayedCards);
    for (const tc of this.tableCards) seen.add(tc.card.id);

    return {
      gameType: 'bisca',
      deckKind: 'italian40',
      observerId: playerId,
      myHand,
      seenCardIds: Array.from(seen),
      knownOpponentCards,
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
    const clone = new BiscaEngine(this.players, this.variants);
    this.copyCommonFieldsInto(clone);
    clone.roundCycle = [...this.roundCycle];
    clone.roundIndex = this.roundIndex;
    clone.dealerIndex = this.dealerIndex;
    clone.currentTurnIndex = this.currentTurnIndex;
    clone.deck = det.deck.map((c) => ({ ...c }));
    clone.hands = new Map();
    for (const p of this.players) {
      clone.hands.set(p.id, (det.hands[p.id] ?? []).map((c) => ({ ...c })));
    }
    clone.bids = new Map(this.bids);
    clone.tricksWon = new Map(this.tricksWon);
    clone.lives = new Map(this.lives);
    clone.eliminatedIds = new Set(this.eliminatedIds);
    clone.tableCards = this.tableCards.map((tc) => ({
      playerId: tc.playerId,
      card: { ...tc.card },
    }));
    clone.currentTrickAssoChoice = this.currentTrickAssoChoice;
    clone.pendingAssoChoicePlayerId = this.pendingAssoChoicePlayerId;
    clone.lastTrick = this.lastTrick
      ? {
          winnerId: this.lastTrick.winnerId,
          cards: this.lastTrick.cards.map((tc) => ({
            playerId: tc.playerId,
            card: { ...tc.card },
          })),
        }
      : undefined;
    clone.pendingTrickWinnerId = this.pendingTrickWinnerId;
    clone.roundHistory = this.roundHistory.map((r) => ({ ...r, results: { ...r.results } }));
    clone.seenPlayedCards = new Set(this.seenPlayedCards);
    return clone;
  }

  public evaluateState(playerId: string): number {
    const bid = this.bids.get(playerId);
    const won = this.tricksWon.get(playerId) ?? 0;
    const remaining = (this.hands.get(playerId) ?? []).length;

    if (bid === null || bid === undefined) {
      return (this.lives.get(playerId) ?? 0) * 10;
    }

    const diff = Math.abs(bid - won);
    if (this.phase === 'round_over' || this.phase === 'game_over') {
      if (diff === 0) {
        return bid >= 3 ? 62 : 40;
      }
      return -20 * diff;
    }

    if (won > bid) return -22 * (won - bid);
    const needed = bid - won;
    if (needed > remaining) return -20 * (needed - remaining);

    let score = needed === 0 ? (bid >= 3 ? 22 : 14) : 6 - needed * 1.5;
    // Slight bonus if holding strong Denari/Spade when still needing tricks, or weak Bastoni when needing 0
    for (const c of this.hands.get(playerId) ?? []) {
      const pwr = isAssoDiDenari(c) ? 100 : getBiscaCardPower(c, 'highest');
      if (needed > 0 && pwr >= 70) score += 2.2;
      if (needed === 0 && pwr <= 35) score += 1.8;
    }
    return score;
  }

  private finalizeTrickOrAdvance(): EngineActionResult {
    const activeCount = this.getActivePlayers().length;
    if (this.tableCards.length === activeCount) {
      const winnerId = determineBiscaTrickWinner(
        this.tableCards,
        this.currentTrickAssoChoice ?? 'highest'
      );
      this.pendingTrickWinnerId = winnerId;
      this.phase = 'trick_resolve';
      this.lastActionText = `${this.getPlayerName(winnerId)} fa la presa!`;
      return { ok: true, scheduleResolveMs: 1500 };
    }

    this.currentTurnIndex = this.findNextActiveIndex(this.currentTurnIndex);
    return { ok: true };
  }

  public handleAction(playerId: string, action: GameAction): EngineActionResult {
    if (action.type === 'NEXT_ROUND') {
      if (this.phase !== 'round_over') {
        return { ok: false, error: 'La mano non è ancora terminata.' };
      }
      this.roundIndex += 1;
      this.roundNumber += 1;
      this.dealerIndex = this.findNextActiveIndex(this.dealerIndex);
      this.startRound();
      return { ok: true };
    }

    if (action.type === 'BISCA_CHOOSE_ASSO') {
      if (this.phase !== 'choosing_asso' || this.pendingAssoChoicePlayerId !== playerId) {
        return { ok: false, error: 'Non devi scegliere il valore dell’Asso di Denari ora.' };
      }
      this.currentTrickAssoChoice = action.value;
      this.pendingAssoChoicePlayerId = null;
      this.phase = 'playing';
      const label = action.value === 'highest' ? 'PRENDE TUTTO' : 'VALE ZERO';
      this.lastActionText = `${this.getPlayerName(playerId)} dichiara Asso di Denari = ${label}!`;
      this.emitEffect('bid', playerId);
      return this.finalizeTrickOrAdvance();
    }

    if (action.type === 'BISCA_BID') {
      if (this.phase !== 'bidding') {
        return { ok: false, error: 'Non è la fase dichiarazioni.' };
      }
      const current = this.players[this.currentTurnIndex];
      if (!current || current.id !== playerId) {
        return { ok: false, error: 'Non è il tuo turno per dichiarare.' };
      }
      const bid = action.bid;
      if (!Number.isInteger(bid) || bid < 0 || bid > this.cardsThisRound) {
        return { ok: false, error: `Dichiarazione non valida (0 - ${this.cardsThisRound}).` };
      }
      const forbidden = this.getForbiddenBid(playerId);
      if (forbidden !== null && bid === forbidden) {
        return {
          ok: false,
          error: `Non puoi chiamare ${forbidden}: la somma totale deve essere diversa da ${this.cardsThisRound}!`,
        };
      }

      this.bids.set(playerId, bid);
      this.emitEffect('bid', playerId);

      const allBid = this.getActivePlayers().every((p) => {
        const b = this.bids.get(p.id);
        return b !== null && b !== undefined;
      });
      if (allBid) {
        this.phase = 'playing';
        this.currentTurnIndex = this.findNextActiveIndex(this.dealerIndex);
        this.lastActionText = `${current.nickname} chiama ${bid}. Si gioca! Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
      } else {
        this.currentTurnIndex = this.findNextActiveIndex(this.currentTurnIndex);
        this.lastActionText = `${current.nickname} chiama ${bid}. Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
      }
      return { ok: true };
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida per Bisca.' };
    }

    if (this.phase !== 'playing') {
      return { ok: false, error: 'Attendi la fine della fase corrente.' };
    }

    const current = this.players[this.currentTurnIndex];
    if (!current || current.id !== playerId) {
      return { ok: false, error: 'Non è il tuo turno.' };
    }

    const hand = this.hands.get(playerId) ?? [];
    const card = this.removeCardFromHand(hand, action.cardId);
    if (!card) {
      return { ok: false, error: 'Carta non trovata in mano.' };
    }

    this.tableCards.push({ playerId, card });
    this.seenPlayedCards.add(card.id);
    this.emitEffect('card_play', playerId);

    if (isAssoDiDenari(card)) {
      if (action.assoValue === 'highest' || action.assoValue === 'lowest') {
        this.currentTrickAssoChoice = action.assoValue;
        const label = action.assoValue === 'highest' ? 'PRENDE TUTTO' : 'VALE ZERO';
        this.lastActionText = `${current.nickname} gioca Asso di Denari (${label})!`;
        return this.finalizeTrickOrAdvance();
      }
      // E.g. 1-card blind round: card was hidden until played -> now let player choose MAX or ZERO!
      this.phase = 'choosing_asso';
      this.pendingAssoChoicePlayerId = playerId;
      this.lastActionText = `${current.nickname} gira l’Asso di Denari! Sceglie se vale Tutto o Zero...`;
      return { ok: true };
    }

    this.lastActionText = `${current.nickname} gioca ${getCardFullNameIT(card)}.`;
    return this.finalizeTrickOrAdvance();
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
    this.currentTrickAssoChoice = null;
    this.pendingTrickWinnerId = null;
    this.emitEffect('trick_win', winnerId);

    const anyCardsLeft = this.getActivePlayers().some(
      (p) => (this.hands.get(p.id)?.length ?? 0) > 0
    );
    if (!anyCardsLeft) {
      this.finishRound();
      return true;
    }

    this.currentTurnIndex = winnerIndex;
    this.phase = 'playing';
    this.lastActionText = `Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
    return true;
  }

  private finishRound(): void {
    const results: BiscaRoundResult['results'] = {};
    const activeBefore = this.getActivePlayers();
    const bonusEarners: string[] = [];

    for (const p of this.players) {
      if (this.eliminatedIds.has(p.id)) {
        results[p.id] = {
          bid: 0,
          tricks: 0,
          livesLost: 0,
          livesGained: 0,
          livesAfter: 0,
          eliminated: true,
        };
        continue;
      }

      const bid = this.bids.get(p.id) ?? 0;
      const tricks = this.tricksWon.get(p.id) ?? 0;
      const prevLives = this.lives.get(p.id) ?? 3;
      const livesLost = Math.abs(bid - tricks);
      // Bonus: chi chiama 3 o più prese e le azzecca esattamente guadagna +1 vita!
      const livesGained = bid >= 3 && tricks === bid ? 1 : 0;
      const livesAfter = Math.max(0, prevLives - livesLost + livesGained);
      this.lives.set(p.id, livesAfter);
      const eliminated = livesAfter <= 0;
      if (eliminated) {
        this.eliminatedIds.add(p.id);
      }
      if (livesGained > 0) {
        bonusEarners.push(`${p.nickname} (+1 vita, chiamata da ${bid})`);
      }

      results[p.id] = {
        bid,
        tricks,
        livesLost,
        livesGained,
        livesAfter,
        eliminated,
      };
    }

    this.roundHistory.push({
      round: this.roundNumber,
      cards: this.cardsThisRound,
      results,
    });

    const bonusNote = bonusEarners.length > 0 ? ` Bonus: ${bonusEarners.join(', ')}!` : '';

    const survivors = this.getActivePlayers();
    if (survivors.length <= 1) {
      this.phase = 'game_over';
      if (survivors.length === 1) {
        this.winnerIds = [survivors[0].id];
        this.winnerLabel = survivors[0].nickname;
        this.lastActionText = `Bisca conclusa! Vince ${this.winnerLabel} con ${this.lives.get(survivors[0].id)} ${this.lives.get(survivors[0].id) === 1 ? 'vita' : 'vite'}!${bonusNote}`;
      } else {
        // Everyone reached 0 on the exact same final round -> least lives lost on final round wins
        const minLost = Math.min(...activeBefore.map((p) => results[p.id].livesLost));
        const best = activeBefore.filter((p) => results[p.id].livesLost === minLost);
        this.winnerIds = best.map((p) => p.id);
        this.winnerLabel = best.map((p) => p.nickname).join(' & ');
        this.lastActionText = `Bisca conclusa all’ultimo respiro! Vince ${this.winnerLabel}!`;
      }
      this.emitEffect('game_over', this.winnerIds[0], this.lastActionText);
    } else {
      this.phase = 'round_over';
      this.lastActionText = `Fine mano ${this.roundNumber}! Restano in gioco ${survivors.length} giocatori.${bonusNote}`;
      this.emitEffect('round_over', undefined, this.lastActionText);
    }
  }

  public chooseMediumAction(playerId: string): GameAction | null {
    if (this.eliminatedIds.has(playerId)) return null;

    if (this.phase === 'choosing_asso' && this.pendingAssoChoicePlayerId === playerId) {
      const bid = this.bids.get(playerId) ?? 0;
      const won = this.tricksWon.get(playerId) ?? 0;
      return { type: 'BISCA_CHOOSE_ASSO', value: won < bid ? 'highest' : 'lowest' };
    }

    const current = this.players[this.currentTurnIndex];
    if (!current || current.id !== playerId) return null;

    if (this.phase === 'bidding') {
      const forbidden = this.getForbiddenBid(playerId);
      const k = this.cardsThisRound;

      // 1-card blind round: estimate win probability from VISIBLE opponents' cards!
      if (k === 1) {
        const oppPowers: number[] = [];
        for (const p of this.getActivePlayers()) {
          if (p.id === playerId) continue;
          const oppCard = this.hands.get(p.id)?.[0];
          if (oppCard) {
            // Asso di Denari in opponent's hand is neutral/high danger; normal power 21..90
            oppPowers.push(isAssoDiDenari(oppCard) ? 75 : getBiscaCardPower(oppCard, 'highest'));
          }
        }
        const maxOpp = oppPowers.length > 0 ? Math.max(...oppPowers) : 50;
        // Median card power in 40-card deck is ~55.5 (Spade 7 / Coppe Asso)
        let desired = maxOpp <= 58 ? 1 : 0;
        if (forbidden !== null && desired === forbidden) {
          desired = desired === 1 ? 0 : 1;
        }
        return { type: 'BISCA_BID', bid: desired };
      }

      const hand = this.hands.get(playerId) ?? [];
      const activeCount = this.getActivePlayers().length;
      let expected = 0;
      for (const c of hand) {
        if (isAssoDiDenari(c)) {
          // Flexible card: counts as ~0.85 controlled trick
          expected += 0.85;
        } else {
          const pwr = getBiscaCardPower(c, 'highest');
          // Top Denari & top Spade are strong winners
          if (c.suit === 'denari') {
            expected += pwr >= 86 ? 0.92 : pwr >= 83 ? 0.72 : 0.45;
          } else if (c.suit === 'spade') {
            expected += pwr >= 68 ? 0.52 : 0.22;
          } else if (c.suit === 'coppe') {
            expected += pwr >= 49 ? 0.2 : 0.05;
          }
        }
      }
      // Adjust slightly for number of active opponents
      expected *= 3 / Math.max(2, activeCount);

      // Slight incentive to bid 3 when hand is already very strong (near 3) for the +1 life bonus!
      if (k >= 3 && expected >= 2.62 && expected < 3) {
        expected += 0.28;
      }

      let bid = Math.max(0, Math.min(k, Math.round(expected)));
      if (forbidden !== null && bid === forbidden) {
        bid = bid > 0 ? bid - 1 : Math.min(k, bid + 1);
      }
      return { type: 'BISCA_BID', bid };
    }

    if (this.phase === 'playing') {
      const hand = this.hands.get(playerId) ?? [];
      if (hand.length === 0) return null;

      const bid = this.bids.get(playerId) ?? 0;
      const won = this.tricksWon.get(playerId) ?? 0;
      const needMore = won < bid;

      const currentBestPower =
        this.tableCards.length > 0
          ? Math.max(
              ...this.tableCards.map((tc) =>
                getBiscaCardPower(tc.card, this.currentTrickAssoChoice ?? 'highest')
              )
            )
          : -1;

      if (needMore) {
        // Prefer winning with cheapest winning card (saving Asso di Denari unless needed or last trick)
        const normalWinners = hand
          .filter((c) => !isAssoDiDenari(c) && getBiscaCardPower(c) > currentBestPower)
          .sort((a, b) => getBiscaCardPower(a) - getBiscaCardPower(b));
        if (normalWinners.length > 0) {
          return { type: 'PLAY_CARD', cardId: normalWinners[0].id };
        }
        const asso = hand.find(isAssoDiDenari);
        if (asso) {
          return { type: 'PLAY_CARD', cardId: asso.id, assoValue: 'highest' };
        }
        // Can't win: dump weakest card
        const sortedWeak = [...hand].sort((a, b) => getBiscaCardPower(a) - getBiscaCardPower(b));
        return { type: 'PLAY_CARD', cardId: sortedWeak[0].id };
      } else {
        // Already hit bid -> MUST avoid winning!
        const normalLosers = hand
          .filter((c) => !isAssoDiDenari(c) && getBiscaCardPower(c) < currentBestPower)
          .sort((a, b) => getBiscaCardPower(b) - getBiscaCardPower(a));
        if (normalLosers.length > 0) {
          return { type: 'PLAY_CARD', cardId: normalLosers[0].id };
        }
        const asso = hand.find(isAssoDiDenari);
        if (asso) {
          return { type: 'PLAY_CARD', cardId: asso.id, assoValue: 'lowest' };
        }
        const sortedWeak = [...hand].sort((a, b) => getBiscaCardPower(a) - getBiscaCardPower(b));
        return { type: 'PLAY_CARD', cardId: sortedWeak[0].id };
      }
    }

    return null;
  }

  public getClientView(playerId: string): GameClientView {
    const rawHand = this.hands.get(playerId) ?? [];
    const currentPlayerId =
      this.phase === 'bidding' || this.phase === 'playing'
        ? this.players[this.currentTurnIndex]?.id ?? null
        : this.phase === 'choosing_asso'
          ? this.pendingAssoChoicePlayerId
          : null;

    const handCounts: Record<string, number> = {};
    const scores: Record<string, number> = {};
    const bidsObj: Record<string, number | null> = {};
    const tricksObj: Record<string, number> = {};
    const livesObj: Record<string, number> = {};

    const isBlindRound = this.cardsThisRound === 1;
    const blindVisibleOpponentCards: Record<string, Card> = {};

    for (const p of this.players) {
      const h = this.hands.get(p.id) ?? [];
      handCounts[p.id] = h.length;
      const lv = this.lives.get(p.id) ?? 0;
      livesObj[p.id] = lv;
      scores[p.id] = lv;
      bidsObj[p.id] = this.bids.get(p.id) ?? null;
      tricksObj[p.id] = this.tricksWon.get(p.id) ?? 0;

      // On 1-card blind round, reveal every OTHER active player's card to playerId!
      if (isBlindRound && p.id !== playerId && h.length > 0) {
        blindVisibleOpponentCards[p.id] = { ...h[0] };
      }
    }

    return {
      gameType: 'bisca',
      phase: this.phase,
      currentTurnPlayerId: currentPlayerId,
      deckCount: this.deck.length,
      trumpCard: null,
      trumpSuit: null,
      myHand: [...rawHand],
      playableCardIds:
        this.phase === 'playing' && currentPlayerId === playerId
          ? rawHand.map((c) => c.id)
          : [],
      handCounts,
      scores,
      isTeamGame: false,
      roundNumber: this.roundNumber,
      lastActionText: this.lastActionText,
      lastEventEffect: this.lastEventEffect,
      winnerIds: this.winnerIds,
      winnerLabel: this.winnerLabel,
      specific: {
        tableCards: [...this.tableCards],
        pendingTrickWinnerId: this.phase === 'trick_resolve' ? this.pendingTrickWinnerId : null,
        lastTrick: this.lastTrick,
        bisca: {
          cardsThisRound: this.cardsThisRound,
          roundIndex: this.roundIndex,
          dealerId: this.players[this.getActiveDealerIndex()]?.id ?? this.players[0].id,
          bids: bidsObj,
          tricksWon: tricksObj,
          lives: livesObj,
          eliminatedPlayerIds: Array.from(this.eliminatedIds),
          forbiddenBid:
            this.phase === 'bidding' && currentPlayerId === playerId
              ? this.getForbiddenBid(playerId)
              : null,
          isBlindRound,
          blindVisibleOpponentCards,
          currentTrickAssoChoice: this.currentTrickAssoChoice,
          pendingAssoChoicePlayerId: this.pendingAssoChoicePlayerId,
          roundHistory: [...this.roundHistory],
        },
      },
    };
  }
}
