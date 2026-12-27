import {
  Card,
  DeckKind,
  GameAction,
  GameClientView,
  GameEventEffect,
  GamePhase,
  GameType,
  GameVariants,
  Player,
  Suit,
} from '../types';

export interface EngineActionResult {
  ok: boolean;
  error?: string;
  /** Optional delay (ms) before the controller invokes resolvePendingTransition() */
  scheduleResolveMs?: number;
}

export interface BotObservation {
  gameType: GameType;
  deckKind: DeckKind;
  observerId: string;
  myHand: Card[];
  seenCardIds: string[];
  knownOpponentCards: Record<string, Card[]>;
  voidSuits: Record<string, Suit[]>;
  handCounts: Record<string, number>;
  deckCount: number;
  bottomTrumpCard: Card | null;
}

export interface Determinization {
  hands: Record<string, Card[]>;
  deck: Card[];
}

export abstract class BaseGameEngine {
  public readonly gameType: GameType;
  protected players: Player[];
  protected variants: GameVariants;
  protected phase: GamePhase = 'playing';
  protected roundNumber = 1;
  protected lastActionText = '';
  protected lastEventEffect?: GameEventEffect;
  protected eventSeq = 0;
  protected winnerIds: string[] = [];
  protected winnerLabel?: string;

  constructor(gameType: GameType, players: Player[], variants: GameVariants) {
    this.gameType = gameType;
    this.players = players.map((p, idx) => ({
      ...p,
      seatIndex: idx,
      team:
        players.length === 4 &&
        (gameType === 'briscola' || gameType === 'scopa' || gameType === 'tressette')
          ? ((idx % 2) as 0 | 1)
          : undefined,
    }));
    this.variants = { ...variants };
  }

  public abstract start(): void;

  public abstract handleAction(playerId: string, action: GameAction): EngineActionResult;

  public abstract getClientView(playerId: string): GameClientView;

  /**
   * Returns all legal actions for playerId in the current state (empty if it's not their turn).
   */
  public abstract getLegalActions(playerId: string): GameAction[];

  /**
   * Returns only publicly observable state + observerId's own hand (no hidden info leaked).
   */
  public abstract getObservation(playerId: string): BotObservation;

  /**
   * Deep-clones this engine with hidden opponent hands and deck replaced by a sampled determinization.
   */
  public abstract cloneWithDeterminization(
    observerId: string,
    det: Determinization
  ): BaseGameEngine;

  /**
   * Fast utility evaluation from playerId's (or their team's) perspective for ISMCTS/rollout leaves.
   */
  public abstract evaluateState(playerId: string): number;

  /**
   * Tactical intermediate heuristic (no hidden deck memory / card counting).
   */
  public abstract chooseMediumAction(playerId: string): GameAction | null;

  /**
   * Called after a brief visual pause (e.g. 1300ms after trick completion)
   * to clear the table, draw cards, and advance turn/round.
   */
  public resolvePendingTransition(): boolean {
    return false;
  }

  /**
   * Backward-compatible bot decision helper delegating to intermediate heuristics.
   */
  public chooseBotAction(playerId: string): GameAction | null {
    return this.chooseMediumAction(playerId);
  }

  public getPlayers(): Player[] {
    return this.players.map((p) => ({ ...p }));
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getPlayerById(id: string): Player | undefined {
    return this.players.find((p) => p.id === id);
  }

  public getPlayerName(id: string): string {
    return this.getPlayerById(id)?.nickname ?? 'Giocatore';
  }

  public getScoreKey(playerId: string, isTeamGame: boolean): string {
    if (!isTeamGame) return playerId;
    const player = this.getPlayerById(playerId);
    return `team-${player?.team ?? 0}`;
  }

  public getTeamLabel(team: 0 | 1): string {
    const members = this.players.filter((p) => p.team === team);
    return members.map((m) => m.nickname).join(' & ');
  }

  protected copyCommonFieldsInto(target: BaseGameEngine): void {
    target.phase = this.phase;
    target.roundNumber = this.roundNumber;
    target.lastActionText = this.lastActionText;
    target.lastEventEffect = this.lastEventEffect ? { ...this.lastEventEffect } : undefined;
    target.eventSeq = this.eventSeq;
    target.winnerIds = [...this.winnerIds];
    target.winnerLabel = this.winnerLabel;
  }

  protected emitEffect(
    type: GameEventEffect['type'],
    actorId?: string,
    message?: string
  ): void {
    this.eventSeq += 1;
    this.lastEventEffect = {
      type,
      actorId,
      message,
      seq: this.eventSeq,
    };
  }

  protected removeCardFromHand(hand: Card[], cardId: string): Card | null {
    const idx = hand.findIndex((c) => c.id === cardId);
    if (idx === -1) return null;
    const [removed] = hand.splice(idx, 1);
    return removed;
  }
}
