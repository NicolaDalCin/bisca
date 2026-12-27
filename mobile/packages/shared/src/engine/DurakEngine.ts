import {
  Card,
  DurakBoutPair,
  GameAction,
  GameClientView,
  GameVariants,
  Player,
  Suit,
} from '../types';
import { createDeck, getCardFullNameIT, shuffleDeck } from '../deck';
import {
  BaseGameEngine,
  BotObservation,
  Determinization,
  EngineActionResult,
} from './BaseGameEngine';

function durakCardPower(rank: number): number {
  // Carte Trevisane order in Durak: 2 < 3 < 4 < 5 < 6 < 7 < Fante(8) < Cavallo(9) < Re(10) < Asso(1)
  return rank === 1 ? 11 : rank;
}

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
  private discardedIds: Set<string> = new Set();
  private knownCards: Map<string, Card[]> = new Map();

  constructor(players: Player[], variants: GameVariants) {
    super('durak', players, variants);
  }

  private get deckKind(): 'italian40' {
    return 'italian40';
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
    this.discardedIds.clear();
    this.knownCards.clear();
    this.winnerIds = [];
    this.winnerLabel = undefined;
    this.roundNumber = 1;

    for (const p of this.players) {
      this.hands.set(p.id, this.deck.splice(0, 6));
      this.knownCards.set(p.id, []);
    }

    const revealed = this.deck.shift()!;
    this.trumpCard = revealed;
    this.trumpSuit = revealed.suit;
    this.deck.push(revealed);

    let firstAttacker = this.players[0].id;
    let lowestTrumpPower = 999;
    for (const p of this.players) {
      const trumps = (this.hands.get(p.id) ?? []).filter((c) => c.suit === this.trumpSuit);
      for (const t of trumps) {
        const pwr = durakCardPower(t.rank);
        if (pwr < lowestTrumpPower) {
          lowestTrumpPower = pwr;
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

  public getLegalActions(playerId: string): GameAction[] {
    if (this.phase !== 'playing') return [];
    if (this.finishedPlayerIds.includes(playerId)) return [];

    const actions: GameAction[] = [];
    const undefended = this.getUndefendedIndices();
    const activeThrowers = this.getActiveThrowerIds();

    if (playerId === this.defenderId) {
      if (!this.defenderTaking && undefended.length > 0) {
        const defMap = this.getDefendableMap(playerId);
        for (const [cardId, targets] of Object.entries(defMap)) {
          for (const targetAttackIndex of targets) {
            actions.push({ type: 'PLAY_CARD', cardId, targetAttackIndex });
          }
        }
        actions.push({ type: 'DURAK_TAKE' });
      }
      return actions;
    }

    // Attacker / Thrower
    if (this.boutPairs.length === 0) {
      if (playerId === this.attackerId) {
        for (const c of this.hands.get(playerId) ?? []) {
          actions.push({ type: 'PLAY_CARD', cardId: c.id });
        }
      }
      return actions;
    }

    if (!this.defenderTaking && undefended.length > 0) {
      return actions;
    }

    if (activeThrowers.includes(playerId) && !this.passedThrowers.has(playerId)) {
      for (const c of this.canThrowAnyCard(playerId)) {
        actions.push({ type: 'PLAY_CARD', cardId: c.id });
      }
      actions.push({ type: 'DURAK_PASS' });
    }
    return actions;
  }

  public getObservation(playerId: string): BotObservation {
    const myHand = [...(this.hands.get(playerId) ?? [])];
    const handCounts: Record<string, number> = {};
    const knownOpponentCards: Record<string, Card[]> = {};

    for (const p of this.players) {
      handCounts[p.id] = this.hands.get(p.id)?.length ?? 0;
      if (p.id !== playerId) {
        const known = this.knownCards.get(p.id) ?? [];
        if (known.length > 0) {
          knownOpponentCards[p.id] = known.map((c) => ({ ...c }));
        }
      }
    }

    const seen = new Set<string>(this.discardedIds);
    for (const pair of this.boutPairs) {
      seen.add(pair.attack.id);
      if (pair.defense) seen.add(pair.defense.id);
    }

    return {
      gameType: 'durak',
      deckKind: this.deckKind,
      observerId: playerId,
      myHand,
      seenCardIds: Array.from(seen),
      knownOpponentCards,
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
    const clone = new DurakEngine(this.players, this.variants);
    this.copyCommonFieldsInto(clone);
    clone.deck = det.deck.map((c) => ({ ...c }));
    clone.hands = new Map();
    for (const p of this.players) {
      clone.hands.set(p.id, (det.hands[p.id] ?? []).map((c) => ({ ...c })));
    }
    clone.trumpCard = this.trumpCard ? { ...this.trumpCard } : null;
    clone.trumpSuit = this.trumpSuit;
    clone.attackerId = this.attackerId;
    clone.defenderId = this.defenderId;
    clone.boutPairs = this.boutPairs.map((pair) => ({
      attack: { ...pair.attack },
      defense: pair.defense ? { ...pair.defense } : null,
    }));
    clone.defenderInitialHandCount = this.defenderInitialHandCount;
    clone.defenderTaking = this.defenderTaking;
    clone.passedThrowers = new Set(this.passedThrowers);
    clone.finishedPlayerIds = [...this.finishedPlayerIds];
    clone.durakPlayerId = this.durakPlayerId;
    clone.discardCount = this.discardCount;
    clone.discardedIds = new Set(this.discardedIds);
    clone.knownCards = new Map();
    for (const [k, list] of this.knownCards.entries()) {
      clone.knownCards.set(k, list.map((c) => ({ ...c })));
    }
    return clone;
  }

  public evaluateState(playerId: string): number {
    if (this.finishedPlayerIds.includes(playerId)) return 120;
    if (this.durakPlayerId === playerId) return -120;

    const myHand = this.hands.get(playerId) ?? [];
    const others = this.players.filter(
      (p) => p.id !== playerId && !this.finishedPlayerIds.includes(p.id)
    );
    const avgOppCount =
      others.length > 0
        ? others.reduce((s, p) => s + (this.hands.get(p.id)?.length ?? 0), 0) / others.length
        : 0;

    let myTrumpPower = 0;
    for (const c of myHand) {
      const pwr = durakCardPower(c.rank);
      if (c.suit === this.trumpSuit) {
        myTrumpPower += 2.2 + pwr * 0.35;
      } else {
        myTrumpPower += pwr * 0.16;
      }
    }

    let score = (avgOppCount - myHand.length) * 10 + myTrumpPower;
    if (this.defenderId === playerId && this.defenderTaking) {
      score -= 18;
    }
    return score;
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
      return durakCardPower(defense.rank) > durakCardPower(attack.rank);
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

  private removeKnownCard(playerId: string, cardId: string): void {
    const known = this.knownCards.get(playerId);
    if (known) {
      this.knownCards.set(
        playerId,
        known.filter((c) => c.id !== cardId)
      );
    }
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
      this.removeKnownCard(playerId, card.id);
      this.boutPairs[chosenTarget].defense = card;
      this.passedThrowers.clear();
      this.lastActionText = `${this.getPlayerName(playerId)} difende con ${getCardFullNameIT(card)}.`;
      this.emitEffect('card_play', playerId);

      this.checkAutoFinishBout();
      return { ok: true };
    }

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
    this.removeKnownCard(playerId, card.id);
    this.boutPairs.push({ attack: card, defense: null });
    this.passedThrowers.clear();

    this.lastActionText =
      this.boutPairs.length === 1
        ? `${this.getPlayerName(playerId)} attacca con ${getCardFullNameIT(card)}.`
        : `${this.getPlayerName(playerId)} butta dentro ${getCardFullNameIT(card)}!`;
    this.emitEffect('card_play', playerId);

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
      const known = this.knownCards.get(this.defenderId) ?? [];
      for (const c of tableCards) {
        if (!known.some((k) => k.id === c.id)) known.push({ ...c });
      }
      this.knownCards.set(this.defenderId, known);
      this.lastActionText = `${this.getPlayerName(this.defenderId)} ha raccolto ${tableCards.length} carte e salta il turno.`;
      this.emitEffect('take', this.defenderId, this.lastActionText);
    } else {
      this.discardCount += tableCards.length;
      for (const c of tableCards) this.discardedIds.add(c.id);
      this.lastActionText = `Bito! ${this.getPlayerName(this.defenderId)} respinge l’attacco.`;
      this.emitEffect('bito', this.defenderId, 'Bito!');
    }

    this.boutPairs = [];
    this.defenderTaking = false;
    this.passedThrowers.clear();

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

  public chooseMediumAction(playerId: string): GameAction | null {
    if (this.phase !== 'playing') return null;
    if (this.finishedPlayerIds.includes(playerId)) return null;

    if (this.boutPairs.length === 0) {
      if (playerId !== this.attackerId) return null;
      const hand = this.hands.get(playerId) ?? [];
      if (hand.length === 0) return null;
      const sorted = [...hand].sort((a, b) => {
        const aScore = (a.suit === this.trumpSuit ? 100 : 0) + durakCardPower(a.rank);
        const bScore = (b.suit === this.trumpSuit ? 100 : 0) + durakCardPower(b.rank);
        return aScore - bScore;
      });
      return { type: 'PLAY_CARD', cardId: sorted[0].id };
    }

    if (playerId === this.defenderId && !this.defenderTaking) {
      const undefended = this.getUndefendedIndices();
      if (undefended.length === 0) return null;
      const defMap = this.getDefendableMap(playerId);
      const hand = this.hands.get(playerId) ?? [];
      const candidateCards = hand.filter((c) => (defMap[c.id]?.length ?? 0) > 0);
      if (candidateCards.length > 0) {
        candidateCards.sort((a, b) => {
          const aScore = (a.suit === this.trumpSuit ? 100 : 0) + durakCardPower(a.rank);
          const bScore = (b.suit === this.trumpSuit ? 100 : 0) + durakCardPower(b.rank);
          return aScore - bScore;
        });
        const card = candidateCards[0];
        // Avoid spending high trumps (Re/Asso) early when deck is still full
        if (
          this.deck.length > 8 &&
          card.suit === this.trumpSuit &&
          durakCardPower(card.rank) >= 10 &&
          this.boutPairs.length <= 2
        ) {
          return { type: 'DURAK_TAKE' };
        }
        return {
          type: 'PLAY_CARD',
          cardId: card.id,
          targetAttackIndex: defMap[card.id][0],
        };
      }
      return { type: 'DURAK_TAKE' };
    }

    const throwers = this.getActiveThrowerIds();
    if (throwers.includes(playerId) && !this.passedThrowers.has(playerId)) {
      const canAct = this.defenderTaking || this.getUndefendedIndices().length === 0;
      if (!canAct) return null;

      const throwables = this.canThrowAnyCard(playerId).filter(
        (c) => c.suit !== this.trumpSuit || this.deck.length === 0
      );
      if (throwables.length > 0 && this.boutPairs.length < 4) {
        throwables.sort((a, b) => durakCardPower(a.rank) - durakCardPower(b.rank));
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
