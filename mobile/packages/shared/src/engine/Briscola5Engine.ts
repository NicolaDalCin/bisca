import {
  Briscola5Breakdown,
  Briscola5PlayerDelta,
  Card,
  GameAction,
  GameClientView,
  GameVariants,
  ItalianSuit,
  Player,
  Suit,
  TrickCard,
} from '../types';
import { createDeck, getCardFullNameIT, ITALIAN_SUITS, shuffleDeck } from '../deck';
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

const CALL_RANK_PRIORITY = [1, 3, 10, 9, 8, 7, 6, 5, 4, 2];

export class Briscola5Engine extends BaseGameEngine {
  private hands: Map<string, Card[]> = new Map();
  private captured: Map<string, Card[]> = new Map();
  private matchScores: Map<string, number> = new Map();
  private tableCards: TrickCard[] = [];
  private lastTrick?: { cards: TrickCard[]; winnerId: string };
  private seenPlayedCards: Set<string> = new Set();

  // Auction & secret partner state
  private highestBid = 0;
  private highestBidderId: string | null = null;
  private passedPlayerIds: Set<string> = new Set();
  private playerBids: Map<string, number | 'pass' | null> = new Map();
  private callerId: string | null = null;
  private calledCard: Card | null = null;
  private actualPartnerId: string | null = null;
  private partnerRevealed = false;
  private isSoloCall = false;
  private trumpSuit: Suit | null = null;

  private currentTurnIndex = 0;
  private startingPlayerIndex = 0;
  private pendingTrickWinnerId: string | null = null;
  private roundBreakdown?: Briscola5Breakdown;

  constructor(players: Player[], variants: GameVariants) {
    super('briscola5', players, variants);
  }

  public start(): void {
    this.matchScores.clear();
    for (const p of this.players) {
      this.matchScores.set(p.id, 0);
    }
    this.roundNumber = 1;
    this.startingPlayerIndex = 0;
    this.startRound();
  }

  private startRound(): void {
    const fullDeck = shuffleDeck(createDeck('italian40'));
    this.hands.clear();
    this.captured.clear();
    this.tableCards = [];
    this.lastTrick = undefined;
    this.seenPlayedCards.clear();

    this.highestBid = 0;
    this.highestBidderId = null;
    this.passedPlayerIds.clear();
    this.playerBids.clear();
    this.callerId = null;
    this.calledCard = null;
    this.actualPartnerId = null;
    this.partnerRevealed = false;
    this.isSoloCall = false;
    this.trumpSuit = null;
    this.pendingTrickWinnerId = null;
    this.roundBreakdown = undefined;
    this.winnerIds = [];
    this.winnerLabel = undefined;

    // Tutte e 40 le carte distribuite subito: 8 carte a testa per i 5 giocatori
    for (const p of this.players) {
      this.hands.set(p.id, fullDeck.splice(0, 8));
      this.captured.set(p.id, []);
      this.playerBids.set(p.id, null);
    }

    this.currentTurnIndex = this.startingPlayerIndex % this.players.length;
    this.phase = 'bidding';
    this.lastActionText = `Asta Briscola a 5! Tocca a ${this.players[this.currentTurnIndex].nickname} aprire (min. 61) o passare.`;
    this.emitEffect('bid', undefined, this.lastActionText);
  }

  private getMinNextBid(): number {
    return this.highestBid === 0 ? 61 : Math.min(120, this.highestBid + 1);
  }

  private canCurrentPlayerPass(): boolean {
    if (this.highestBidderId !== null) return true;
    // Last remaining player when all 4 others passed must open at 61+
    return this.passedPlayerIds.size < this.players.length - 1;
  }

  private advanceAuctionTurn(): void {
    const activePlayers = this.players.filter((p) => !this.passedPlayerIds.has(p.id));
    if (activePlayers.length === 1 && this.highestBidderId === activePlayers[0].id) {
      this.concludeAuction(this.highestBidderId);
      return;
    }

    for (let offset = 1; offset <= this.players.length; offset++) {
      const idx = (this.currentTurnIndex + offset) % this.players.length;
      if (!this.passedPlayerIds.has(this.players[idx].id)) {
        this.currentTurnIndex = idx;
        return;
      }
    }
  }

  private concludeAuction(winnerId: string): void {
    this.callerId = winnerId;
    const callerIdx = this.players.findIndex((p) => p.id === winnerId);
    this.currentTurnIndex = callerIdx >= 0 ? callerIdx : 0;
    this.phase = 'calling_card';
    this.lastActionText = `${this.getPlayerName(winnerId)} vince l’asta a ${this.highestBid}! Sceglie la carta da chiamare...`;
    this.emitEffect('bid', winnerId, this.lastActionText);
  }

  public getLegalActions(playerId: string): GameAction[] {
    if (this.phase === 'bidding') {
      if (this.players[this.currentTurnIndex]?.id !== playerId) return [];
      const actions: GameAction[] = [];
      if (this.canCurrentPlayerPass()) {
        actions.push({ type: 'BRISCOLA5_PASS' });
      }
      if (this.highestBid < 120) {
        const minBid = this.getMinNextBid();
        const stepCandidates = new Set<number>([
          minBid,
          Math.min(120, minBid + 1),
          Math.min(120, minBid + 2),
          Math.min(120, minBid + 4),
          Math.min(120, minBid + 7),
        ]);
        for (const bid of stepCandidates) {
          if (bid >= minBid && bid <= 120) {
            actions.push({ type: 'BRISCOLA5_BID', bid });
          }
        }
      }
      return actions;
    }

    if (this.phase === 'calling_card') {
      if (this.callerId !== playerId) return [];
      const myHandIds = new Set((this.hands.get(playerId) ?? []).map((c) => c.id));
      const actions: GameAction[] = [];
      for (const suit of ITALIAN_SUITS) {
        for (const rank of CALL_RANK_PRIORITY) {
          if (!myHandIds.has(`${suit}-${rank}`)) {
            actions.push({ type: 'BRISCOLA5_CALL', suit, rank });
          }
        }
      }
      return actions;
    }

    if (this.phase === 'playing') {
      if (this.players[this.currentTurnIndex]?.id !== playerId) return [];
      const hand = this.hands.get(playerId) ?? [];
      return hand.map((c) => ({ type: 'PLAY_CARD', cardId: c.id }));
    }

    return [];
  }

  public getObservation(playerId: string): BotObservation {
    const myHand = [...(this.hands.get(playerId) ?? [])];
    const handCounts: Record<string, number> = {};
    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
    }

    const seen = new Set<string>(this.seenPlayedCards);
    for (const tc of this.tableCards) seen.add(tc.card.id);
    for (const p of this.players) {
      for (const c of this.captured.get(p.id) ?? []) seen.add(c.id);
    }

    return {
      gameType: 'briscola5',
      deckKind: 'italian40',
      observerId: playerId,
      myHand,
      seenCardIds: Array.from(seen),
      knownOpponentCards: {},
      voidSuits: {},
      handCounts,
      deckCount: 0,
      bottomTrumpCard: null,
    };
  }

  public cloneWithDeterminization(
    _observerId: string,
    det: Determinization
  ): BaseGameEngine {
    const clone = new Briscola5Engine(this.players, this.variants);
    this.copyCommonFieldsInto(clone);
    clone.hands = new Map();
    for (const p of this.players) {
      clone.hands.set(p.id, (det.hands[p.id] ?? []).map((c) => ({ ...c })));
    }
    clone.captured = new Map();
    for (const [k, pile] of this.captured.entries()) {
      clone.captured.set(k, pile.map((c) => ({ ...c })));
    }
    clone.matchScores = new Map(this.matchScores);
    clone.tableCards = this.tableCards.map((tc) => ({
      playerId: tc.playerId,
      card: { ...tc.card },
    }));
    clone.lastTrick = this.lastTrick
      ? {
          winnerId: this.lastTrick.winnerId,
          cards: this.lastTrick.cards.map((tc) => ({
            playerId: tc.playerId,
            card: { ...tc.card },
          })),
        }
      : undefined;
    clone.seenPlayedCards = new Set(this.seenPlayedCards);
    clone.highestBid = this.highestBid;
    clone.highestBidderId = this.highestBidderId;
    clone.passedPlayerIds = new Set(this.passedPlayerIds);
    clone.playerBids = new Map(this.playerBids);
    clone.callerId = this.callerId;
    clone.calledCard = this.calledCard ? { ...this.calledCard } : null;
    clone.partnerRevealed = this.partnerRevealed;
    clone.isSoloCall = this.isSoloCall;
    clone.trumpSuit = this.trumpSuit;
    clone.currentTurnIndex = this.currentTurnIndex;
    clone.startingPlayerIndex = this.startingPlayerIndex;
    clone.pendingTrickWinnerId = this.pendingTrickWinnerId;
    clone.roundBreakdown = this.roundBreakdown ? { ...this.roundBreakdown } : undefined;

    // If partner is still hidden, infer partner in this determinized world from whoever holds calledCard
    if (this.calledCard && !this.partnerRevealed) {
      const holder = this.players.find((p) =>
        (clone.hands.get(p.id) ?? []).some((c) => c.id === this.calledCard!.id)
      );
      clone.actualPartnerId = holder?.id ?? this.actualPartnerId;
      clone.isSoloCall = clone.actualPartnerId === clone.callerId;
    } else {
      clone.actualPartnerId = this.actualPartnerId;
    }

    return clone;
  }

  private isCallerSide(playerId: string): boolean {
    return playerId === this.callerId || playerId === this.actualPartnerId;
  }

  public evaluateState(playerId: string): number {
    if (!this.callerId) return 0;

    let callerSidePts = 0;
    let defendersPts = 0;
    for (const p of this.players) {
      const pts = this.calculatePilePoints(this.captured.get(p.id) ?? []);
      if (this.isCallerSide(p.id)) callerSidePts += pts;
      else defendersPts += pts;
    }

    const onCallerSide = this.isCallerSide(playerId);
    const target = Math.max(61, this.highestBid);
    const defendersTarget = 121 - target;

    let score = onCallerSide
      ? callerSidePts - defendersPts + (callerSidePts >= target ? 35 : 0)
      : defendersPts - callerSidePts + (defendersPts >= defendersTarget ? 35 : 0);

    // Value remaining trumps/points in hand
    const hand = this.hands.get(playerId) ?? [];
    for (const c of hand) {
      if (c.suit === this.trumpSuit) {
        score += 2.2 + (BRISCOLA_STRENGTH[c.rank] ?? 0) * 0.45;
      } else if (c.rank === 1) {
        score += 2.0;
      } else if (c.rank === 3) {
        score += 1.4;
      }
    }

    if (this.phase === 'round_over' || this.phase === 'game_over') {
      const callerWon = callerSidePts >= target;
      score += callerWon === onCallerSide ? 45 : -45;
    }

    return score;
  }

  public handleAction(playerId: string, action: GameAction): EngineActionResult {
    if (action.type === 'NEXT_ROUND') {
      if (this.phase !== 'round_over') {
        return { ok: false, error: 'La mano non è ancora conclusa.' };
      }
      this.roundNumber += 1;
      this.startingPlayerIndex = (this.startingPlayerIndex + 1) % this.players.length;
      this.startRound();
      return { ok: true };
    }

    if (this.phase === 'bidding') {
      const current = this.players[this.currentTurnIndex];
      if (!current || current.id !== playerId) {
        return { ok: false, error: 'Non è il tuo turno all’asta.' };
      }

      if (action.type === 'BRISCOLA5_PASS') {
        if (!this.canCurrentPlayerPass()) {
          return {
            ok: false,
            error: 'Tutti gli altri hanno passato: devi aprire almeno a 61.',
          };
        }
        this.passedPlayerIds.add(playerId);
        this.playerBids.set(playerId, 'pass');
        this.lastActionText = `${current.nickname} passa.`;
        this.emitEffect('bid', playerId);
        this.advanceAuctionTurn();
        return { ok: true };
      }

      if (action.type === 'BRISCOLA5_BID') {
        const minBid = this.getMinNextBid();
        if (!Number.isInteger(action.bid) || action.bid < minBid || action.bid > 120) {
          return {
            ok: false,
            error: `Offerta non valida: devi chiamare tra ${minBid} e 120.`,
          };
        }
        this.highestBid = action.bid;
        this.highestBidderId = playerId;
        this.playerBids.set(playerId, action.bid);
        this.lastActionText = `${current.nickname} chiama ${action.bid}!`;
        this.emitEffect('bid', playerId);

        const activeCount = this.players.filter((p) => !this.passedPlayerIds.has(p.id)).length;
        if (action.bid === 120 || activeCount === 1) {
          this.concludeAuction(playerId);
        } else {
          this.advanceAuctionTurn();
        }
        return { ok: true };
      }

      return { ok: false, error: 'Durante l’asta puoi solo offrire un punteggio o passare.' };
    }

    if (this.phase === 'calling_card') {
      if (action.type !== 'BRISCOLA5_CALL') {
        return { ok: false, error: 'Il chiamante deve scegliere la carta di Briscola.' };
      }
      if (this.callerId !== playerId) {
        return { ok: false, error: 'Solo il vincitore dell’asta può chiamare la carta.' };
      }
      if (!ITALIAN_SUITS.includes(action.suit) || action.rank < 1 || action.rank > 10) {
        return { ok: false, error: 'Carta chiamata non valida.' };
      }

      const cardId = `${action.suit}-${action.rank}`;
      const called: Card = { id: cardId, suit: action.suit, rank: action.rank, deck: 'italian40' };
      this.calledCard = called;
      this.trumpSuit = action.suit;

      const holder = this.players.find((p) =>
        (this.hands.get(p.id) ?? []).some((c) => c.id === cardId)
      );
      this.actualPartnerId = holder?.id ?? playerId;
      this.isSoloCall = this.actualPartnerId === this.callerId;
      this.partnerRevealed = false;

      this.currentTurnIndex = this.startingPlayerIndex % this.players.length;
      this.phase = 'playing';
      this.lastActionText = `${this.getPlayerName(playerId)} chiama ${getCardFullNameIT(called)} a ${this.highestBid}! Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
      this.emitEffect('bid', playerId, this.lastActionText);
      return { ok: true };
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida in questa fase.' };
    }

    if (this.phase !== 'playing') {
      return { ok: false, error: 'Attendi la fine della presa.' };
    }

    const currentPlayer = this.players[this.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      return { ok: false, error: 'Non è il tuo turno.' };
    }

    const hand = this.hands.get(playerId) ?? [];
    const card = this.removeCardFromHand(hand, action.cardId);
    if (!card) {
      return { ok: false, error: 'Carta non trovata nella tua mano.' };
    }

    this.tableCards.push({ playerId, card });
    this.seenPlayedCards.add(card.id);

    let revealNotice = '';
    if (this.calledCard && card.id === this.calledCard.id && !this.partnerRevealed) {
      this.partnerRevealed = true;
      revealNotice = this.isSoloCall
        ? ' — GIOCA DA SOLO!'
        : ' — È IL SOCIO!';
    }

    this.lastActionText = `${currentPlayer.nickname} gioca ${getCardFullNameIT(card)}${revealNotice}`;
    this.emitEffect('card_play', playerId);

    if (this.tableCards.length === this.players.length) {
      const winnerId = this.determineTrickWinner(this.tableCards);
      this.pendingTrickWinnerId = winnerId;
      this.phase = 'trick_resolve';
      this.lastActionText = revealNotice
        ? `${currentPlayer.nickname}${revealNotice} · Prende ${this.getPlayerName(winnerId)}!`
        : `${this.getPlayerName(winnerId)} prende la mano!`;
      return { ok: true, scheduleResolveMs: 1400 };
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
    const pile = this.captured.get(winnerId) ?? [];
    for (const tc of this.tableCards) {
      pile.push(tc.card);
    }
    this.captured.set(winnerId, pile);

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
    this.partnerRevealed = true;
    const callerId = this.callerId!;
    const partnerId = this.actualPartnerId ?? callerId;
    const isSolo = callerId === partnerId;

    let callerTeamPoints = 0;
    for (const p of this.players) {
      if (p.id === callerId || p.id === partnerId) {
        callerTeamPoints += this.calculatePilePoints(this.captured.get(p.id) ?? []);
      }
    }
    const defendersPoints = 120 - callerTeamPoints;
    const callerWon = callerTeamPoints >= this.highestBid;

    const deltas: Briscola5PlayerDelta[] = this.players.map((p) => {
      let role: 'Chiamante' | 'Socio' | 'Difensore' = 'Difensore';
      let delta = 0;
      if (p.id === callerId) {
        role = 'Chiamante';
        delta = isSolo ? (callerWon ? 4 : -4) : callerWon ? 2 : -2;
      } else if (p.id === partnerId) {
        role = 'Socio';
        delta = callerWon ? 1 : -1;
      } else {
        role = 'Difensore';
        delta = callerWon ? -1 : 1;
      }
      const totalScore = (this.matchScores.get(p.id) ?? 0) + delta;
      this.matchScores.set(p.id, totalScore);
      return {
        playerId: p.id,
        label: p.nickname,
        role,
        delta,
        totalScore,
      };
    });

    this.roundBreakdown = {
      callerId,
      partnerId,
      isSoloCall: isSolo,
      calledCard: this.calledCard!,
      targetBid: this.highestBid,
      callerTeamPoints,
      defendersPoints,
      callerWon,
      deltas,
    };

    if (callerWon) {
      this.winnerIds = isSolo ? [callerId] : [callerId, partnerId];
      this.winnerLabel = isSolo
        ? `${this.getPlayerName(callerId)} (in solitaria)`
        : `${this.getPlayerName(callerId)} & ${this.getPlayerName(partnerId)}`;
      this.lastActionText = `Chiamata riuscita (${callerTeamPoints}/${this.highestBid} pt)! Vincono ${this.winnerLabel}!`;
    } else {
      this.winnerIds = this.players
        .filter((p) => p.id !== callerId && p.id !== partnerId)
        .map((p) => p.id);
      this.winnerLabel = 'I Difensori';
      this.lastActionText = `Chiamata fallita (${callerTeamPoints}/${this.highestBid} pt)! Vincono i Difensori!`;
    }

    this.phase = 'round_over';
    this.emitEffect('round_over', this.winnerIds[0], this.lastActionText);
  }

  private evaluateBestSuitForHand(hand: Card[]): {
    bestSuit: ItalianSuit;
    maxBid: number;
  } {
    let bestSuit: ItalianSuit = 'denari';
    let bestStrength = -1;

    for (const suit of ITALIAN_SUITS) {
      const suitCards = hand.filter((c) => c.suit === suit);
      let s = suitCards.length * 9;
      for (const c of suitCards) {
        if (c.rank === 1) s += 11;
        else if (c.rank === 3) s += 9;
        else if (c.rank === 10) s += 5;
        else if (c.rank === 9) s += 4;
        else if (c.rank === 8) s += 3;
        else s += 1;
      }
      if (s > bestStrength) {
        bestStrength = s;
        bestSuit = suit;
      }
    }

    // Add side Aces/3s strength
    const sidePower = hand
      .filter((c) => c.suit !== bestSuit)
      .reduce((acc, c) => acc + (c.rank === 1 ? 6 : c.rank === 3 ? 4 : 0), 0);

    const total = bestStrength + sidePower;
    // Calibrated realistic Italian auction ceiling (61..88)
    let maxBid = 0;
    if (total >= 34) {
      maxBid = Math.min(88, Math.max(61, Math.round(52 + (total - 28) * 0.9)));
    }
    return { bestSuit, maxBid };
  }

  public chooseMediumAction(playerId: string): GameAction | null {
    const hand = this.hands.get(playerId) ?? [];

    if (this.phase === 'bidding') {
      if (this.players[this.currentTurnIndex]?.id !== playerId) return null;
      const minBid = this.getMinNextBid();
      const { maxBid } = this.evaluateBestSuitForHand(hand);

      if (!this.canCurrentPlayerPass()) {
        return { type: 'BRISCOLA5_BID', bid: Math.max(61, Math.min(64, maxBid || 61)) };
      }
      if (maxBid >= minBid && minBid <= 120) {
        const bump = maxBid - minBid >= 6 ? 2 : maxBid - minBid >= 3 ? 1 : 0;
        return { type: 'BRISCOLA5_BID', bid: Math.min(120, minBid + bump) };
      }
      return { type: 'BRISCOLA5_PASS' };
    }

    if (this.phase === 'calling_card') {
      if (this.callerId !== playerId) return null;
      const { bestSuit } = this.evaluateBestSuitForHand(hand);
      const owned = new Set(hand.map((c) => c.id));
      for (const rank of CALL_RANK_PRIORITY) {
        if (!owned.has(`${bestSuit}-${rank}`)) {
          return { type: 'BRISCOLA5_CALL', suit: bestSuit, rank };
        }
      }
      return { type: 'BRISCOLA5_CALL', suit: bestSuit, rank: 1 };
    }

    if (this.phase !== 'playing') return null;
    if (this.players[this.currentTurnIndex]?.id !== playerId) return null;
    if (hand.length === 0) return null;

    const iAmCaller = playerId === this.callerId;
    const iAmPartner = playerId === this.actualPartnerId && !this.isSoloCall;

    if (this.tableCards.length > 0) {
      const currentWinnerId = this.determineTrickWinner(this.tableCards);
      const allyWinning =
        (iAmPartner && currentWinnerId === this.callerId) ||
        (iAmCaller && this.partnerRevealed && currentWinnerId === this.actualPartnerId) ||
        (!iAmCaller &&
          !iAmPartner &&
          currentWinnerId !== this.callerId &&
          (!this.partnerRevealed || currentWinnerId !== this.actualPartnerId));

      const tablePoints = this.tableCards.reduce(
        (s, tc) => s + (BRISCOLA_POINTS[tc.card.rank] ?? 0),
        0
      );

      // Load points if our ally is winning and few players remain
      if (allyWinning && this.tableCards.length >= this.players.length - 2) {
        const nonTrumps = hand.filter((c) => c.suit !== this.trumpSuit);
        if (nonTrumps.length > 0) {
          nonTrumps.sort(
            (a, b) => (BRISCOLA_POINTS[b.rank] ?? 0) - (BRISCOLA_POINTS[a.rank] ?? 0)
          );
          if ((BRISCOLA_POINTS[nonTrumps[0].rank] ?? 0) >= 3) {
            return { type: 'PLAY_CARD', cardId: nonTrumps[0].id };
          }
        }
      }

      if (!allyWinning && tablePoints >= 4) {
        const winningCards = hand.filter((card) => {
          const sim = [...this.tableCards, { playerId, card }];
          return this.determineTrickWinner(sim) === playerId;
        });
        if (winningCards.length > 0) {
          if (tablePoints >= 10) {
            winningCards.sort(
              (a, b) =>
                (a.suit === this.trumpSuit ? 15 : 0) +
                (BRISCOLA_STRENGTH[a.rank] ?? 0) -
                ((b.suit === this.trumpSuit ? 15 : 0) + (BRISCOLA_STRENGTH[b.rank] ?? 0))
            );
            return { type: 'PLAY_CARD', cardId: winningCards[0].id };
          }
          const nonTrumpWinners = winningCards.filter((c) => c.suit !== this.trumpSuit);
          if (nonTrumpWinners.length > 0) {
            nonTrumpWinners.sort(
              (a, b) => (BRISCOLA_STRENGTH[b.rank] ?? 0) - (BRISCOLA_STRENGTH[a.rank] ?? 0)
            );
            return { type: 'PLAY_CARD', cardId: nonTrumpWinners[0].id };
          }
        }
      }
    }

    // Default: discard lowest-value non-trump (and avoid revealing calledCard prematurely unless useful)
    const sorted = [...hand].sort((a, b) => {
      const aCalled = this.calledCard && a.id === this.calledCard.id ? 40 : 0;
      const bCalled = this.calledCard && b.id === this.calledCard.id ? 40 : 0;
      const aTrump = a.suit === this.trumpSuit ? 100 : 0;
      const bTrump = b.suit === this.trumpSuit ? 100 : 0;
      const aPts = (BRISCOLA_POINTS[a.rank] ?? 0) * 3 + (BRISCOLA_STRENGTH[a.rank] ?? 0);
      const bPts = (BRISCOLA_POINTS[b.rank] ?? 0) * 3 + (BRISCOLA_STRENGTH[b.rank] ?? 0);
      return aTrump + aCalled + aPts - (bTrump + bCalled + bPts);
    });
    return { type: 'PLAY_CARD', cardId: sorted[0].id };
  }

  public getClientView(playerId: string): GameClientView {
    const myHand = this.hands.get(playerId) ?? [];
    const currentPlayerId =
      this.phase === 'bidding' || this.phase === 'playing'
        ? this.players[this.currentTurnIndex]?.id ?? null
        : this.phase === 'calling_card'
          ? this.callerId
          : null;

    const handCounts: Record<string, number> = {};
    const scores: Record<string, number> = {};
    const capturedCounts: Record<string, number> = {};
    const playerBidsObj: Record<string, number | 'pass' | null> = {};

    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
      scores[p.id] = this.matchScores.get(p.id) ?? 0;
      capturedCounts[p.id] = (this.captured.get(p.id) ?? []).length;
      playerBidsObj[p.id] = this.playerBids.get(p.id) ?? null;
    }

    // Keep partner strictly secret until revealed, round over, or to the partner themselves!
    const canSeePartner =
      this.partnerRevealed ||
      this.phase === 'round_over' ||
      this.phase === 'game_over' ||
      (this.actualPartnerId !== null && playerId === this.actualPartnerId);

    return {
      gameType: 'briscola5',
      phase: this.phase,
      currentTurnPlayerId: currentPlayerId,
      deckCount: 0,
      trumpCard: this.calledCard,
      trumpSuit: this.trumpSuit,
      myHand: [...myHand],
      playableCardIds:
        this.phase === 'playing' && currentPlayerId === playerId
          ? myHand.map((c) => c.id)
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
        lastTrick: this.lastTrick,
        capturedCounts,
        briscola5: {
          highestBid: this.highestBid,
          highestBidderId: this.highestBidderId,
          passedPlayerIds: Array.from(this.passedPlayerIds),
          playerBids: playerBidsObj,
          callerId: this.callerId,
          calledCard: this.calledCard,
          partnerId: canSeePartner ? this.actualPartnerId : null,
          partnerRevealed: this.partnerRevealed,
          isSoloCall: canSeePartner ? this.isSoloCall : false,
          minNextBid: this.getMinNextBid(),
          canPass: this.canCurrentPlayerPass(),
          breakdown: this.roundBreakdown,
        },
      },
    };
  }
}
