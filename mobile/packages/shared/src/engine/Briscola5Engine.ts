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

const SUIT_LABEL_IT: Record<ItalianSuit, string> = {
  coppe: 'Coppe',
  denari: 'Denari',
  bastoni: 'Bastoni',
  spade: 'Spade',
};

interface BotAuctionProfile {
  bestSuit: ItalianSuit;
  trueMaxBid: number;
  bluffCeiling: number;
  jumpBias: number;
}

export class Briscola5Engine extends BaseGameEngine {
  private hands: Map<string, Card[]> = new Map();
  private captured: Map<string, Card[]> = new Map();
  private matchScores: Map<string, number> = new Map();
  private tableCards: TrickCard[] = [];
  private lastTrick?: { cards: TrickCard[]; winnerId: string };
  private seenPlayedCards: Set<string> = new Set();

  // Auction, secret partner & post-trick-1 trump state
  private highestBid = 0;
  private highestBidderId: string | null = null;
  private passedPlayerIds: Set<string> = new Set();
  private playerBids: Map<string, number | 'pass' | null> = new Map();
  private botProfiles: Map<string, BotAuctionProfile> = new Map();
  private callerId: string | null = null;
  private calledCard: Card | null = null;
  private actualPartnerId: string | null = null;
  private partnerRevealed = false;
  private isSoloCall = false;
  private trumpSuit: Suit | null = null;
  private trickNumber = 1;
  private trick2LeaderIndex = 0;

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
    this.botProfiles.clear();
    this.callerId = null;
    this.calledCard = null;
    this.actualPartnerId = null;
    this.partnerRevealed = false;
    this.isSoloCall = false;
    this.trumpSuit = null;
    this.trickNumber = 1;
    this.trick2LeaderIndex = 0;
    this.pendingTrickWinnerId = null;
    this.roundBreakdown = undefined;
    this.winnerIds = [];
    this.winnerLabel = undefined;

    // Tutte e 40 le carte distribuite subito: 8 carte a testa
    for (const p of this.players) {
      const hand = fullDeck.splice(0, 8);
      this.hands.set(p.id, hand);
      this.captured.set(p.id, []);
      this.playerBids.set(p.id, null);
      this.botProfiles.set(p.id, this.buildBotAuctionProfile(hand));
    }

    this.currentTurnIndex = this.startingPlayerIndex % this.players.length;
    this.phase = 'bidding';
    this.lastActionText = `Asta Briscola a 5! Tocca a ${this.players[this.currentTurnIndex].nickname} aprire (min. 61) o passare.`;
    this.emitEffect('bid', undefined, this.lastActionText);
  }

  /**
   * Computes a smart, realistic Italian Briscola Chiamata hand evaluation + strategic bluff/raise profile.
   */
  private buildBotAuctionProfile(hand: Card[]): BotAuctionProfile {
    let bestSuit: ItalianSuit = 'denari';
    let bestSuitScore = -1;

    for (const suit of ITALIAN_SUITS) {
      const sc = hand.filter((c) => c.suit === suit);
      let s = sc.length * 10;
      const hasAsso = sc.some((c) => c.rank === 1);
      const hasTre = sc.some((c) => c.rank === 3);
      for (const c of sc) {
        if (c.rank === 1) s += 13;
        else if (c.rank === 3) s += 11;
        else if (c.rank === 10) s += 6;
        else if (c.rank === 9) s += 4.5;
        else if (c.rank === 8) s += 3;
        else s += 1.5;
      }
      // Synergy bonus when missing Asso or 3 (calling it adds a huge partner card!)
      if (sc.length >= 3 && (!hasAsso || !hasTre)) {
        s += 7;
      }
      if (s > bestSuitScore) {
        bestSuitScore = s;
        bestSuit = suit;
      }
    }

    // Side Aces, 3s, and voids (short suits let you ruff after Trick 1!)
    const sidePower = hand
      .filter((c) => c.suit !== bestSuit)
      .reduce((acc, c) => acc + (c.rank === 1 ? 8 : c.rank === 3 ? 5.5 : c.rank === 10 ? 2 : 0), 0);
    const voidCount = ITALIAN_SUITS.filter(
      (s) => s !== bestSuit && !hand.some((c) => c.suit === s)
    ).length;

    const total = bestSuitScore + sidePower + voidCount * 4;

    // Realistic ceiling: weak hand -> 0 (pass), solid hand -> 63..74, monster hand -> 75..92
    let trueMaxBid = 0;
    if (total >= 42) {
      trueMaxBid = Math.min(92, Math.max(61, Math.round(58 + (total - 40) * 0.78)));
    }

    // Controlled strategic bluffing: ~28% chance on borderline hands to push opponents +3..+6 pts before folding
    const roll = Math.random();
    let bluffCeiling = trueMaxBid;
    if (trueMaxBid === 0 && total >= 33 && roll < 0.28) {
      bluffCeiling = 63 + Math.floor(Math.random() * 5); // 63..67 pressure bluff
    } else if (trueMaxBid >= 61 && trueMaxBid <= 72 && roll < 0.25) {
      bluffCeiling = Math.min(76, trueMaxBid + 2 + Math.floor(Math.random() * 4));
    }

    // Strong hands sometimes jump +2/+3 to intimidate opponents
    const jumpBias = trueMaxBid >= 76 ? 3 : trueMaxBid >= 69 ? 2 : 1;

    return { bestSuit, trueMaxBid, bluffCeiling, jumpBias };
  }

  private getMinNextBid(): number {
    return this.highestBid === 0 ? 61 : Math.min(120, this.highestBid + 1);
  }

  private canCurrentPlayerPass(): boolean {
    if (this.highestBidderId !== null) return true;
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
    this.lastActionText = `${this.getPlayerName(winnerId)} vince l’asta a ${this.highestBid}! Sceglie la carta del Compagno...`;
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

    if (this.phase === 'choosing_trump') {
      if (this.callerId !== playerId) return [];
      return ITALIAN_SUITS.map((suit) => ({ type: 'BRISCOLA5_CHOOSE_TRUMP', suit }));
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
    clone.botProfiles = new Map(this.botProfiles);
    clone.callerId = this.callerId;
    clone.calledCard = this.calledCard ? { ...this.calledCard } : null;
    clone.partnerRevealed = this.partnerRevealed;
    clone.isSoloCall = this.isSoloCall;
    clone.trumpSuit = this.trumpSuit;
    clone.trickNumber = this.trickNumber;
    clone.trick2LeaderIndex = this.trick2LeaderIndex;
    clone.currentTurnIndex = this.currentTurnIndex;
    clone.startingPlayerIndex = this.startingPlayerIndex;
    clone.pendingTrickWinnerId = this.pendingTrickWinnerId;
    clone.roundBreakdown = this.roundBreakdown ? { ...this.roundBreakdown } : undefined;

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

    const hand = this.hands.get(playerId) ?? [];
    for (const c of hand) {
      if (this.trumpSuit && c.suit === this.trumpSuit) {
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
        return { ok: false, error: 'Il chiamante deve scegliere la carta del Compagno.' };
      }
      if (this.callerId !== playerId) {
        return { ok: false, error: 'Solo il vincitore dell’asta può chiamare il Compagno.' };
      }
      if (!ITALIAN_SUITS.includes(action.suit) || action.rank < 1 || action.rank > 10) {
        return { ok: false, error: 'Carta chiamata non valida.' };
      }

      const cardId = `${action.suit}-${action.rank}`;
      const called: Card = { id: cardId, suit: action.suit, rank: action.rank, deck: 'italian40' };
      this.calledCard = called;
      // Regola autentica: il seme di Briscola NON si dichiara ancora! Si decide dopo il 1° giro!
      this.trumpSuit = null;
      this.trickNumber = 1;

      const holder = this.players.find((p) =>
        (this.hands.get(p.id) ?? []).some((c) => c.id === cardId)
      );
      this.actualPartnerId = holder?.id ?? playerId;
      this.isSoloCall = this.actualPartnerId === this.callerId;
      this.partnerRevealed = false;

      this.currentTurnIndex = this.startingPlayerIndex % this.players.length;
      this.phase = 'playing';
      this.lastActionText = `${this.getPlayerName(playerId)} chiama ${getCardFullNameIT(called)} a ${this.highestBid}! 1° giro senza briscola — tocca a ${this.players[this.currentTurnIndex].nickname}.`;
      this.emitEffect('bid', playerId, this.lastActionText);
      return { ok: true };
    }

    if (this.phase === 'choosing_trump') {
      if (action.type !== 'BRISCOLA5_CHOOSE_TRUMP') {
        return { ok: false, error: 'Il chiamante deve scegliere il seme di Briscola.' };
      }
      if (this.callerId !== playerId) {
        return { ok: false, error: 'Solo il Chiamante sceglie la Briscola dopo il 1° giro.' };
      }
      if (!ITALIAN_SUITS.includes(action.suit)) {
        return { ok: false, error: 'Seme di Briscola non valido.' };
      }

      this.trumpSuit = action.suit;
      this.currentTurnIndex = this.trick2LeaderIndex;
      this.phase = 'playing';
      this.lastActionText = `${this.getPlayerName(playerId)} dichiara Briscola: ${SUIT_LABEL_IT[action.suit]}! Tocca a ${this.players[this.currentTurnIndex].nickname}.`;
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
      revealNotice = this.isSoloCall ? ' — GIOCA DA SOLO!' : ' — È IL SOCIO!';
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

    // Dopo il 1° giro, il Chiamante decide il seme di Briscola!
    if (this.trickNumber === 1 && this.trumpSuit === null && this.callerId) {
      this.trickNumber = 2;
      this.trick2LeaderIndex = winnerIndex;
      const callerIdx = this.players.findIndex((p) => p.id === this.callerId);
      this.currentTurnIndex = callerIdx >= 0 ? callerIdx : 0;
      this.phase = 'choosing_trump';
      this.lastActionText = `1° giro finito! Ora ${this.getPlayerName(this.callerId)} sceglie il seme di Briscola.`;
      return true;
    }

    this.trickNumber += 1;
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
      const bestIsTrump = this.trumpSuit !== null && best.card.suit === this.trumpSuit;
      const chalIsTrump = this.trumpSuit !== null && challenger.card.suit === this.trumpSuit;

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

  public chooseMediumAction(playerId: string): GameAction | null {
    const hand = this.hands.get(playerId) ?? [];

    if (this.phase === 'bidding') {
      if (this.players[this.currentTurnIndex]?.id !== playerId) return null;
      const minBid = this.getMinNextBid();
      const profile = this.botProfiles.get(playerId) ?? this.buildBotAuctionProfile(hand);
      const activeCount = this.players.filter((p) => !this.passedPlayerIds.has(p.id)).length;

      if (!this.canCurrentPlayerPass()) {
        return {
          type: 'BRISCOLA5_BID',
          bid: Math.max(61, Math.min(64, profile.trueMaxBid || 61)),
        };
      }

      // Smart raise & bluff logic:
      // 1. If we genuinely want the hand (minBid <= trueMaxBid): jump strategically when comfortable
      if (profile.trueMaxBid >= minBid && minBid <= 120) {
        const margin = profile.trueMaxBid - minBid;
        const jump =
          margin >= 8 && activeCount >= 3
            ? profile.jumpBias
            : margin >= 4
              ? Math.min(2, profile.jumpBias)
              : 0;
        return { type: 'BRISCOLA5_BID', bid: Math.min(profile.trueMaxBid, minBid + jump) };
      }

      // 2. Controlled bluff raise: only push when opponents are still in and we're below bluffCeiling
      if (
        profile.bluffCeiling >= minBid &&
        minBid <= 74 &&
        activeCount >= 2 &&
        this.highestBidderId !== null
      ) {
        return { type: 'BRISCOLA5_BID', bid: minBid };
      }

      return { type: 'BRISCOLA5_PASS' };
    }

    if (this.phase === 'calling_card') {
      if (this.callerId !== playerId) return null;
      const profile = this.botProfiles.get(playerId) ?? this.buildBotAuctionProfile(hand);
      const owned = new Set(hand.map((c) => c.id));
      for (const rank of CALL_RANK_PRIORITY) {
        if (!owned.has(`${profile.bestSuit}-${rank}`)) {
          return { type: 'BRISCOLA5_CALL', suit: profile.bestSuit, rank };
        }
      }
      return { type: 'BRISCOLA5_CALL', suit: profile.bestSuit, rank: 1 };
    }

    if (this.phase === 'choosing_trump') {
      if (this.callerId !== playerId) return null;
      // Evaluate remaining 7 cards + called partner card synergy after observing Trick 1!
      let bestSuit: ItalianSuit = (this.calledCard?.suit as ItalianSuit) ?? 'denari';
      let bestScore = -1;

      for (const suit of ITALIAN_SUITS) {
        const sc = hand.filter((c) => c.suit === suit);
        let score = sc.length * 10;
        for (const c of sc) {
          score += (BRISCOLA_STRENGTH[c.rank] ?? 0) * 1.4;
        }
        // Strong bonus if partner's called card is in this suit and hasn't been played yet
        if (
          this.calledCard &&
          this.calledCard.suit === suit &&
          !this.seenPlayedCards.has(this.calledCard.id)
        ) {
          score += 12;
        }
        if (score > bestScore) {
          bestScore = score;
          bestSuit = suit;
        }
      }

      return { type: 'BRISCOLA5_CHOOSE_TRUMP', suit: bestSuit };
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

      if (allyWinning && this.tableCards.length >= this.players.length - 2) {
        const nonTrumps = hand.filter((c) => !this.trumpSuit || c.suit !== this.trumpSuit);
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
                (this.trumpSuit && a.suit === this.trumpSuit ? 15 : 0) +
                (BRISCOLA_STRENGTH[a.rank] ?? 0) -
                ((this.trumpSuit && b.suit === this.trumpSuit ? 15 : 0) +
                  (BRISCOLA_STRENGTH[b.rank] ?? 0))
            );
            return { type: 'PLAY_CARD', cardId: winningCards[0].id };
          }
          const nonTrumpWinners = winningCards.filter(
            (c) => !this.trumpSuit || c.suit !== this.trumpSuit
          );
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
      const aCalled = this.calledCard && a.id === this.calledCard.id ? 40 : 0;
      const bCalled = this.calledCard && b.id === this.calledCard.id ? 40 : 0;
      const aTrump = this.trumpSuit && a.suit === this.trumpSuit ? 100 : 0;
      const bTrump = this.trumpSuit && b.suit === this.trumpSuit ? 100 : 0;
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
        : this.phase === 'calling_card' || this.phase === 'choosing_trump'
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
          trickNumber: this.trickNumber,
          breakdown: this.roundBreakdown,
        },
      },
    };
  }
}
