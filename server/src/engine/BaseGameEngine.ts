import {
  Card,
  GameAction,
  GameClientView,
  GameEventEffect,
  GamePhase,
  GameType,
  GameVariants,
  Player,
} from '@bisca/shared';

export interface EngineActionResult {
  ok: boolean;
  error?: string;
  /** Optional delay (ms) before RoomManager invokes resolvePendingTransition() */
  scheduleResolveMs?: number;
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
      team: players.length === 4 ? ((idx % 2) as 0 | 1) : undefined,
    }));
    this.variants = variants;
  }

  public abstract start(): void;

  public abstract handleAction(playerId: string, action: GameAction): EngineActionResult;

  public abstract getClientView(playerId: string): GameClientView;

  /**
   * Called after a brief visual pause (e.g. 1300ms after trick completion)
   * to clear the table, draw cards, and advance turn/round.
   */
  public resolvePendingTransition(): boolean {
    return false;
  }

  /**
   * Optional bot decision helper so hosts can fill seats with bots for solo testing or 2+2 play.
   */
  public chooseBotAction(_playerId: string): GameAction | null {
    return null;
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
