import {
  Card,
  createDeck,
  DurakBoutPair,
  GameAction,
  GameClientView,
  GameVariants,
  getCardFullNameIT,
  Player,
  shuffleDeck,
  Suit,
} from '@bisca/shared';
import { BaseGameEngine, EngineActionResult } from './BaseGameEngine';

export class DurakEngine extends BaseGameEngine {
  private deck: Card[] = [];
  private hands: Map<string, Card[]> = new Map();
  private trumpCard: Card | null = null;
  private trumpSuit: Suit | null = null;
  private attackerId = '';
  private defenderId = '';
  private boutPairs: DurakBoutPair[] = [];
  private defenderInitialHandCount = 6;
  private defenderTaking = false;
  private passedThrowers: Set<string> = new Set();
  private finishedPlayerIds: string[] = [];
  private durakPlayerId: string | null = null;
  private discardCount = 0;

  constructor(players: Player[], variants: GameVariants) {
    super('durak', players, variants);
  }

  private get deckKind(): 'french36' | 'french52' {
    return this.variants.durakDeckSize === 52 ? 'french52' : 'french36';
  }

  public start(): void {
    this.deck = shuffleDeck(createDeck(this.deckKind));
    this.hands.clear();
    this.boutPairs = [];
    this.defenderTaking = false;
    this.passedThrowers.clear();
    this.finishedPlayerIds = [];
    this.durakPlayerId = null;
    this.discardCount = 0;
    this.winnerIds = [];
    this.winnerLabel = undefined;
    this.roundNumber = 1;

    // Deal 6 cards each
    for (const p of this.players) {
      this.hands.set(p.id, this.deck.splice(0, 6));
    }

    // Reveal trump at bottom of deck
    const revealed = this.deck.shift()!;
    this.trumpCard = revealed;
    this.trumpSuit = revealed.suit;
    this.deck.push(revealed);

    // First attacker = player with lowest trump card in hand (or seat 0)
    let firstAttacker = this.players[0].id;
    let lowestTrumpRank = 999;
    for (const p of this.players) {
      const trumps = (this.hands.get(p.id) ?? []).filter((c) => c.suit === this.trumpSuit);
      for (const t of trumps) {
        if (t.rank < lowestTrumpRank) {
          lowestTrumpRank = t.rank;
          firstAttacker = p.id;
        }
      }
    }

    this.attackerId = firstAttacker;
    this.defenderId = this.getNextActivePlayerId(this.attackerId);
    this.defenderInitialHandCount = this.hands.get(this.defenderId)?.length ?? 0;
    this.phase = 'playing';
    this.lastActionText = `Briscola: ${getCardFullNameIT(revealed)}. ${this.getPlayerName(this.attackerId)} attacca ${this.getPlayerName(this.defenderId)}!`;
    this.emitEffect('card_play', undefined, this.lastActionText);
  }

  private getActivePlayers(): Player[] {
    return this.players.filter((p) => !this.finishedPlayerIds.includes(p.id));
  }

  private getNextActivePlayerId(fromPlayerId: string): string {
    const startIdx = this.players.findIndex((p) => p.id === fromPlayerId);
    for (let offset = 1; offset <= this.players.length; offset++) {
      const candidate = this.players[(startIdx + offset) % this.players.length];
      if (!this.finishedPlayerIds.includes(candidate.id)) {
        return candidate.id;
      }
    }
    return fromPlayerId;
  }

  private getActiveThrowerIds(): string[] {
    if (this.boutPairs.length === 0) {
      return [this.attackerId];
    }
    return this.getActivePlayers()
      .filter((p) => p.id !== this.defenderId && (this.hands.get(p.id)?.length ?? 0) > 0)
      .map((p) => p.id);
  }

  private getTableRanks(): Set<number> {
    const ranks = new Set<number>();
    for (const pair of this.boutPairs) {
      ranks.add(pair.attack.rank);
      if (pair.defense) ranks.add(pair.defense.rank);
    }
    return ranks;
  }

  private getMaxBoutAttacks(): number {
    return Math.min(6, this.defenderInitialHandCount);
  }

  public canBeat(attack: Card, defense: Card): boolean {
    if (defense.suit === attack.suit) {
      return defense.rank > attack.rank;
    }
    if (defense.suit === this.trumpSuit && attack.suit !== this.trumpSuit) {
      return true;
    }
    return false;
  }

  private getUndefendedIndices(): number[] {
    const res: number[] = [];
    this.boutPairs.forEach((p, idx) => {
      if (!p.defense) res.push(idx);
    });
    return res;
  }

  private canThrowAnyCard(playerId: string): Card[] {
    if (this.boutPairs.length >= this.getMaxBoutAttacks()) return [];
    const hand = this.hands.get(playerId) ?? [];
    if (this.boutPairs.length === 0) {
      return playerId === this.attackerId ? [...hand] : [];
    }
    if (playerId === this.defenderId) return [];
    if (this.finishedPlayerIds.includes(playerId)) return [];
    const ranks = this.getTableRanks();
    return hand.filter((c) => ranks.has(c.rank));
  }

  private getDefendableMap(playerId: string): Record<string, number[]> {
    const map: Record<string, number[]> = {};
    if (playerId !== this.defenderId || this.defenderTaking) return map;
    const undefended = this.getUndefendedIndices();
    if (undefended.length === 0) return map;
    const hand = this.hands.get(playerId) ?? [];
    for (const card of hand) {
      const targets = undefended.filter((idx) => this.canBeat(this.boutPairs[idx].attack, card));
      if (targets.length > 0) {
        map[card.id] = targets;
      }
    }
    return map;
  }

  public handleAction(playerId: string, action: GameAction): EngineActionResult {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'La partita è terminata.' };
    }

    if (this.finishedPlayerIds.includes(playerId)) {
      return { ok: false, error: 'Sei già uscito salvo dalla partita!' };
    }

    if (action.type === 'DURAK_TAKE') {
      if (playerId !== this.defenderId) {
        return { ok: false, error: 'Solo il difensore può raccogliere le carte.' };
      }
      if (this.boutPairs.length === 0 || this.getUndefendedIndices().length === 0) {
        return { ok: false, error: 'Non ci sono carte scoperte da prendere.' };
      }
      if (this.defenderTaking) {
        return { ok: false, error: 'Hai già deciso di raccogliere.' };
      }

      this.defenderTaking = true;
      this.passedThrowers.clear();
      this.lastActionText = `${this.getPlayerName(this.defenderId)} raccoglie! Gli attaccanti possono aggiungere carte uguali o confermare.`;
      this.emitEffect('take', playerId);

      // If nobody can throw any more cards, finish immediately
      this.checkAutoFinishBout();
      return { ok: true };
    }

    if (action.type === 'DURAK_PASS') {
      const throwers = this.getActiveThrowerIds();
      if (!throwers.includes(playerId)) {
        return { ok: false, error: 'Non puoi passare ora.' };
      }
      if (this.boutPairs.length === 0) {
        return { ok: false, error: 'Devi prima giocare almeno una carta d’attacco.' };
      }
      if (!this.defenderTaking && this.getUndefendedIndices().length > 0) {
        return { ok: false, error: 'Attendi che il difensore risponda alle carte scoperte.' };
      }

      this.passedThrowers.add(playerId);
      const allPassed = throwers.every((id) => this.passedThrowers.has(id));
      if (allPassed) {
        this.finishBout(this.defenderTaking);
      } else {
        this.lastActionText = `${this.getPlayerName(playerId)} passa (Bito).`;
      }
      return { ok: true };
    }

    if (action.type !== 'PLAY_CARD') {
      return { ok: false, error: 'Azione non valida per Durak.' };
    }

    // Defender playing a defense card
    if (playerId === this.defenderId) {
      if (this.defenderTaking) {
        return { ok: false, error: 'Hai già scelto di prendere le carte.' };
      }
      const defendMap = this.getDefendableMap(playerId);
      const targets = defendMap[action.cardId];
      if (!targets || targets.length === 0) {
        return { ok: false, error: 'Questa carta non può battere nessun attacco scoperto.' };
      }
      const chosenTarget =
        action.targetAttackIndex !== undefined && targets.includes(action.targetAttackIndex)
          ? action.targetAttackIndex
          : targets[0];

      const hand = this.hands.get(playerId) ?? [];
      const card = this.removeCardFromHand(hand, action.cardId)!;
      this.boutPairs[chosenTarget].defense = card;
      this.passedThrowers.clear();
      this.lastActionText = `${this.getPlayerName(playerId)} difende con ${getCardFullNameIT(card)}.`;
      this.emitEffect('card_play', playerId);

      // If all pairs are now defended and defender ran out of cards or max attacks reached, auto-bito!
      this.checkAutoFinishBout();
      return { ok: true };
    }

    // Attacker / Thrower playing an attack or throw-in card
    const throwable = this.canThrowAnyCard(playerId);
    if (!throwable.some((c) => c.id === action.cardId)) {
      return {
        ok: false,
        error:
          this.boutPairs.length === 0
            ? 'Solo l’attaccante può aprire il turno.'
            : 'Puoi aggiungere solo carte con lo stesso valore già sul tavolo.',
      };
    }

    const hand = this.hands.get(playerId) ?? [];
    const card = this.removeCardFromHand(hand, action.cardId)!;
    this.boutPairs.push({ attack: card, defense: null });
    this.passedThrowers.clear();

    this.lastActionText =
      this.boutPairs.length === 1
        ? `${this.getPlayerName(playerId)} attacca con ${getCardFullNameIT(card)}.`
        : `${this.getPlayerName(playerId)} butta dentro ${getCardFullNameIT(card)}!`;
    this.emitEffect('card_play', playerId);

    // If defender is taking and we hit max attacks or no more throwables, resolve
    if (this.defenderTaking) {
      this.checkAutoFinishBout();
    }
    return { ok: true };
  }

  private checkAutoFinishBout(): void {
    const throwers = this.getActiveThrowerIds();
    const anyCanThrow = throwers.some((id) => this.canThrowAnyCard(id).length > 0);
    const defenderHandCount = this.hands.get(this.defenderId)?.length ?? 0;

    if (this.defenderTaking) {
      if (!anyCanThrow || this.boutPairs.length >= this.getMaxBoutAttacks()) {
        this.finishBout(true);
      }
      return;
    }

    // All attacks defended?
    if (this.getUndefendedIndices().length === 0) {
      if (
        defenderHandCount === 0 ||
        this.boutPairs.length >= this.getMaxBoutAttacks() ||
        !anyCanThrow
      ) {
        this.finishBout(false);
      }
    }
  }

  private finishBout(defenderTook: boolean): void {
    const tableCards: Card[] = [];
    for (const pair of this.boutPairs) {
      tableCards.push(pair.attack);
      if (pair.defense) tableCards.push(pair.defense);
    }

    if (defenderTook) {
      const defHand = this.hands.get(this.defenderId) ?? [];
      defHand.push(...tableCards);
      this.hands.set(this.defenderId, defHand);
      this.lastActionText = `${this.getPlayerName(this.defenderId)} ha raccolto ${tableCards.length} carte e salta il turno.`;
      this.emitEffect('take', this.defenderId, this.lastActionText);
    } else {
      this.discardCount += tableCards.length;
      this.lastActionText = `Bito! ${this.getPlayerName(this.defenderId)} respinge l’attacco.`;
      this.emitEffect('bito', this.defenderId, 'Bito!');
    }

    this.boutPairs = [];
    this.defenderTaking = false;
    this.passedThrowers.clear();

    // Refill hands up to 6: primary attacker -> other active throwers -> defender last
    const drawOrder: string[] = [];
    const attackerIdx = this.players.findIndex((p) => p.id === this.attackerId);
    for (let offset = 0; offset < this.players.length; offset++) {
      const p = this.players[(attackerIdx + offset) % this.players.length];
      if (!this.finishedPlayerIds.includes(p.id) && p.id !== this.defenderId) {
        drawOrder.push(p.id);
      }
    }
    if (!this.finishedPlayerIds.includes(this.defenderId)) {
      drawOrder.push(this.defenderId);
    }

    for (const pid of drawOrder) {
      const hand = this.hands.get(pid) ?? [];
      while (hand.length < 6 && this.deck.length > 0) {
        const drawn = this.deck.shift();
        if (drawn) hand.push(drawn);
      }
      this.hands.set(pid, hand);
    }

    // Mark players who emptied their hands with empty deck as finished (safe!)
    if (this.deck.length === 0) {
      for (const pid of drawOrder) {
        if ((this.hands.get(pid)?.length ?? 0) === 0 && !this.finishedPlayerIds.includes(pid)) {
          this.finishedPlayerIds.push(pid);
        }
      }
    }

    const remaining = this.getActivePlayers();
    if (remaining.length <= 1) {
      this.phase = 'game_over';
      if (remaining.length === 1) {
        this.durakPlayerId = remaining[0].id;
        this.winnerIds = [...this.finishedPlayerIds];
        this.winnerLabel = `${remaining[0].nickname} è il Durak!`;
        this.lastActionText = `Partita finita! ${remaining[0].nickname} resta con le carte in mano ed è il Durak!`;
      } else {
        this.durakPlayerId = null;
        this.winnerIds = this.players.map((p) => p.id);
        this.winnerLabel = 'Pareggio!';
        this.lastActionText = 'Pareggio: tutti sono usciti contemporaneamente!';
      }
      this.emitEffect('game_over', this.winnerIds[0], this.lastActionText);
      return;
    }

    // Determine next attacker & defender
    if (defenderTook) {
      this.attackerId = this.getNextActivePlayerId(this.defenderId);
    } else {
      this.attackerId = this.finishedPlayerIds.includes(this.defenderId)
        ? this.getNextActivePlayerId(this.defenderId)
        : this.defenderId;
    }
    this.defenderId = this.getNextActivePlayerId(this.attackerId);
    this.defenderInitialHandCount = this.hands.get(this.defenderId)?.length ?? 0;
    this.roundNumber += 1;
  }

  public chooseBotAction(playerId: string): GameAction | null {
    if (this.phase !== 'playing') return null;
    if (this.finishedPlayerIds.includes(playerId)) return null;

    // 1. Opening attack
    if (this.boutPairs.length === 0) {
      if (playerId !== this.attackerId) return null;
      const hand = this.hands.get(playerId) ?? [];
      if (hand.length === 0) return null;
      const sorted = [...hand].sort((a, b) => {
        const aScore = (a.suit === this.trumpSuit ? 100 : 0) + a.rank;
        const bScore = (b.suit === this.trumpSuit ? 100 : 0) + b.rank;
        return aScore - bScore;
      });
      return { type: 'PLAY_CARD', cardId: sorted[0].id };
    }

    // 2. Defender turn if there are undefended cards
    if (playerId === this.defenderId && !this.defenderTaking) {
      const undefended = this.getUndefendedIndices();
      if (undefended.length === 0) return null;
      const defMap = this.getDefendableMap(playerId);
      const hand = this.hands.get(playerId) ?? [];
      const candidateCards = hand.filter((c) => (defMap[c.id]?.length ?? 0) > 0);
      if (candidateCards.length > 0) {
        // Defend with lowest non-trump, or lowest trump
        candidateCards.sort((a, b) => {
          const aScore = (a.suit === this.trumpSuit ? 100 : 0) + a.rank;
          const bScore = (b.suit === this.trumpSuit ? 100 : 0) + b.rank;
          return aScore - bScore;
        });
        const card = candidateCards[0];
        return {
          type: 'PLAY_CARD',
          cardId: card.id,
          targetAttackIndex: defMap[card.id][0],
        };
      }
      return { type: 'DURAK_TAKE' };
    }

    // 3. Thrower turn (when all defended or defenderTaking)
    const throwers = this.getActiveThrowerIds();
    if (throwers.includes(playerId) && !this.passedThrowers.has(playerId)) {
      const canAct = this.defenderTaking || this.getUndefendedIndices().length === 0;
      if (!canAct) return null;

      const throwables = this.canThrowAnyCard(playerId).filter(
        (c) => c.suit !== this.trumpSuit || this.deck.length === 0
      );
      if (throwables.length > 0 && this.boutPairs.length < 4) {
        throwables.sort((a, b) => a.rank - b.rank);
        return { type: 'PLAY_CARD', cardId: throwables[0].id };
      }
      return { type: 'DURAK_PASS' };
    }

    return null;
  }

  public getClientView(playerId: string): GameClientView {
    const myHand = this.hands.get(playerId) ?? [];
    const handCounts: Record<string, number> = {};
    const scores: Record<string, number> = {};

    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
      scores[p.id] = this.finishedPlayerIds.includes(p.id) ? 1 : 0;
    }

    const undefended = this.getUndefendedIndices();
    const activeThrowers = this.getActiveThrowerIds();
    const defendMap = this.getDefendableMap(playerId);

    let playableCardIds: string[] = [];
    if (this.phase === 'playing' && !this.finishedPlayerIds.includes(playerId)) {
      if (playerId === this.defenderId) {
        playableCardIds = Object.keys(defendMap);
      } else {
        playableCardIds = this.canThrowAnyCard(playerId).map((c) => c.id);
      }
    }

    const canTake =
      this.phase === 'playing' &&
      playerId === this.defenderId &&
      !this.defenderTaking &&
      undefended.length > 0;

    const canPassBito =
      this.phase === 'playing' &&
      activeThrowers.includes(playerId) &&
      !this.passedThrowers.has(playerId) &&
      this.boutPairs.length > 0 &&
      (this.defenderTaking || undefended.length === 0);

    // Highlight primary active player for turn badge
    let currentTurnPlayerId: string | null = null;
    if (this.phase === 'playing') {
      if (this.boutPairs.length === 0) {
        currentTurnPlayerId = this.attackerId;
      } else if (!this.defenderTaking && undefended.length > 0) {
        currentTurnPlayerId = this.defenderId;
      } else {
        const waitingThrower = activeThrowers.find((id) => !this.passedThrowers.has(id));
        currentTurnPlayerId = waitingThrower ?? this.attackerId;
      }
    }

    return {
      gameType: 'durak',
      phase: this.phase,
      currentTurnPlayerId,
      deckCount: this.deck.length,
      trumpCard: this.trumpCard,
      trumpSuit: this.trumpSuit,
      myHand: [...myHand],
      playableCardIds,
      handCounts,
      scores,
      isTeamGame: false,
      roundNumber: this.roundNumber,
      lastActionText: this.lastActionText,
      lastEventEffect: this.lastEventEffect,
      winnerIds: this.winnerIds,
      winnerLabel: this.winnerLabel,
      specific: {
        durak: {
          attackerId: this.attackerId,
          defenderId: this.defenderId,
          activeThrowerIds: activeThrowers,
          passedThrowerIds: Array.from(this.passedThrowers),
          boutPairs: this.boutPairs.map((p) => ({ ...p })),
          defenderTaking: this.defenderTaking,
          canPassBito,
          canTake,
          defendableAttackIndices: defendMap,
          finishedPlayerIds: [...this.finishedPlayerIds],
          durakPlayerId: this.durakPlayerId,
          discardCount: this.discardCount,
        },
      },
    };
  }
}
