import {
  BaseGameEngine,
  BotDifficulty,
  chooseBotActionAsync,
  createGameEngine,
  GameAction,
  GameClientView,
  GameType,
  Player,
  PlayerMediaState,
  RoomPublicState,
  RoomSettings,
  validatePlayerCountForGame,
} from '@bisca/shared';

const BOT_PRESETS = [
  { name: 'Bot Beppe', color: '#D97706', icon: '♠' },
  { name: 'Bot Gina', color: '#059669', icon: '♦' },
  { name: 'Bot Toni', color: '#DC2626', icon: '♣' },
  { name: 'Bot Clara', color: '#2563EB', icon: '♥' },
  { name: 'Bot Nane', color: '#7C3AED', icon: '★' },
  { name: 'Bot Piero', color: '#0D9488', icon: '♣' },
  { name: 'Bot Rosa', color: '#DB2777', icon: '♦' },
];

export interface LocalRoomCallbacks {
  onRoomState: (room: RoomPublicState) => void;
  onGameView: (playerId: string, view: GameClientView) => void;
  onError: (playerId: string | 'ALL', message: string) => void;
}

export class LocalRoomController {
  private room: RoomPublicState;
  private engine: BaseGameEngine | null = null;
  private callbacks: LocalRoomCallbacks;
  private resolveTimer: ReturnType<typeof setTimeout> | null = null;
  private botRunning = false;
  private thinkingBotId: string | null = null;
  private matchSeq = 0;
  private disposed = false;

  constructor(
    roomCode: string,
    hostPlayer: Pick<Player, 'id' | 'nickname' | 'avatarColor' | 'avatarIcon'>,
    initialSettings: RoomSettings | undefined,
    callbacks: LocalRoomCallbacks
  ) {
    this.callbacks = callbacks;
    const host: Player = {
      id: hostPlayer.id,
      nickname: hostPlayer.nickname.trim() || 'Tu',
      avatarColor: hostPlayer.avatarColor || '#059669',
      avatarIcon: hostPlayer.avatarIcon || '♠',
      seatIndex: 0,
      connected: true,
      isHost: true,
      mediaState: { audioEnabled: false, videoEnabled: false },
    };

    const settings: RoomSettings = initialSettings ?? {
      gameType: 'briscola',
      variants: {
        maxPlayers: 2,
        briscolaBestOf: 1,
        scopaTargetScore: 11,
        tressetteTargetScore: 21,
        durakDeckSize: 36,
        biscaMaxCards: 5,
        biscaPattern: 'up-down',
        biscaAssoDenariRule: 'highest',
      },
    };

    this.room = {
      code: roomCode.toUpperCase(),
      status: 'lobby',
      hostId: host.id,
      players: [host],
      settings: {
        gameType: settings.gameType,
        variants: { ...settings.variants },
      },
      createdAt: Date.now(),
    };
    this.reindexPlayers();
  }

  public getRoomState(): RoomPublicState {
    return {
      ...this.room,
      players: this.room.players.map((p) => ({ ...p, mediaState: { ...p.mediaState } })),
      settings: {
        gameType: this.room.settings.gameType,
        variants: { ...this.room.settings.variants },
      },
    };
  }

  public getGameViewForPlayer(playerId: string): GameClientView | null {
    if (!this.engine || this.room.status !== 'playing') return null;
    const view = this.engine.getClientView(playerId);
    return {
      ...view,
      thinkingBotId: this.thinkingBotId,
    };
  }

  public emitCurrentStateToAll(): void {
    if (this.disposed) return;
    this.callbacks.onRoomState(this.getRoomState());
    if (this.engine && this.room.status === 'playing') {
      for (const p of this.room.players) {
        if (p.isBot) continue;
        const v = this.getGameViewForPlayer(p.id);
        if (v) this.callbacks.onGameView(p.id, v);
      }
    }
  }

  public addOrReconnectRemotePlayer(
    playerMeta: Pick<Player, 'id' | 'nickname' | 'avatarColor' | 'avatarIcon'>
  ): { ok: true } | { ok: false; error: string } {
    const existing = this.room.players.find((p) => p.id === playerMeta.id);
    if (existing) {
      existing.connected = true;
      if (playerMeta.nickname?.trim()) existing.nickname = playerMeta.nickname.trim().slice(0, 20);
      if (playerMeta.avatarColor) existing.avatarColor = playerMeta.avatarColor;
      if (playerMeta.avatarIcon) existing.avatarIcon = playerMeta.avatarIcon;
      this.emitCurrentStateToAll();
      return { ok: true };
    }

    if (this.room.status !== 'lobby') {
      return { ok: false, error: 'La partita è già in corso.' };
    }

    // If room is full with bots, replace one bot automatically to let a real friend sit down!
    if (this.room.players.length >= this.room.settings.variants.maxPlayers) {
      const botIdx = this.room.players.findIndex((p) => p.isBot);
      if (botIdx >= 0) {
        this.room.players.splice(botIdx, 1);
      } else {
        return { ok: false, error: 'La stanza è al completo.' };
      }
    }

    this.room.players.push({
      id: playerMeta.id,
      nickname: playerMeta.nickname?.trim().slice(0, 20) || 'Amico',
      avatarColor: playerMeta.avatarColor || '#D97706',
      avatarIcon: playerMeta.avatarIcon || '♦',
      seatIndex: this.room.players.length,
      connected: true,
      isHost: false,
      mediaState: { audioEnabled: false, videoEnabled: false },
    });
    this.reindexPlayers();
    this.emitCurrentStateToAll();
    return { ok: true };
  }

  public markRemoteDisconnected(playerId: string): void {
    const p = this.room.players.find((x) => x.id === playerId && !x.isBot);
    if (!p) return;
    if (this.room.status === 'lobby') {
      this.room.players = this.room.players.filter((x) => x.id !== playerId);
      this.reindexPlayers();
    } else {
      p.connected = false;
    }
    this.emitCurrentStateToAll();
  }

  public updateSettings(settings: RoomSettings): void {
    if (this.room.status !== 'lobby') return;

    let maxPlayers = settings.variants.maxPlayers;
    if (settings.gameType === 'briscola5') {
      maxPlayers = 5;
    } else if (settings.gameType === 'scopa') {
      if (maxPlayers !== 2 && maxPlayers !== 4) maxPlayers = 4;
    } else if (settings.gameType === 'bisca') {
      if (maxPlayers < 2 || maxPlayers > 8) maxPlayers = 5;
    } else {
      if (maxPlayers > 4) maxPlayers = 4;
    }

    // Trim bots if maxPlayers reduced
    while (this.room.players.length > maxPlayers) {
      const botIdx = this.room.players.findIndex((p) => p.isBot);
      if (botIdx >= 0) {
        this.room.players.splice(botIdx, 1);
      } else {
        const cap = settings.gameType === 'bisca' ? 8 : settings.gameType === 'briscola5' ? 5 : 4;
        maxPlayers = Math.min(cap, Math.max(2, this.room.players.length)) as typeof maxPlayers;
        break;
      }
    }

    this.room.settings = {
      gameType: settings.gameType,
      variants: {
        ...this.room.settings.variants,
        ...settings.variants,
        maxPlayers,
        biscaAssoDenariRule:
          settings.variants.biscaAssoDenariRule ??
          this.room.settings.variants.biscaAssoDenariRule ??
          'highest',
      },
    };
    this.reindexPlayers();
    this.emitCurrentStateToAll();
  }

  public addBot(difficulty: BotDifficulty = 'medium'): void {
    if (this.room.status !== 'lobby') return;
    if (this.room.players.length >= this.room.settings.variants.maxPlayers) return;

    const existingBots = this.room.players.filter((p) => p.isBot).length;
    const preset = BOT_PRESETS[existingBots % BOT_PRESETS.length];
    const bot: Player = {
      id: `bot-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      nickname: preset.name,
      avatarColor: preset.color,
      avatarIcon: preset.icon,
      seatIndex: this.room.players.length,
      connected: true,
      isHost: false,
      isBot: true,
      botDifficulty: difficulty,
      mediaState: { audioEnabled: false, videoEnabled: false },
    };
    this.room.players.push(bot);
    this.reindexPlayers();
    this.emitCurrentStateToAll();
  }

  public setBotDifficulty(botId: string, difficulty: BotDifficulty): void {
    const bot = this.room.players.find((p) => p.id === botId && p.isBot);
    if (!bot) return;
    bot.botDifficulty = difficulty;
    this.emitCurrentStateToAll();
  }

  public removeBot(botId: string): void {
    if (this.room.status !== 'lobby') return;
    const idx = this.room.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx < 0) return;
    this.room.players.splice(idx, 1);
    this.reindexPlayers();
    this.emitCurrentStateToAll();
  }

  public fillRemainingWithBots(difficulty: BotDifficulty): void {
    while (this.room.players.length < this.room.settings.variants.maxPlayers) {
      this.addBot(difficulty);
    }
  }

  public updateMediaState(playerId: string, mediaState: PlayerMediaState): void {
    const p = this.room.players.find((x) => x.id === playerId);
    if (!p) return;
    p.mediaState = {
      audioEnabled: Boolean(mediaState.audioEnabled),
      videoEnabled: Boolean(mediaState.videoEnabled),
    };
    this.callbacks.onRoomState(this.getRoomState());
  }

  public startGame(): boolean {
    const targetPlayers = this.room.settings.variants.maxPlayers;
    if (this.room.players.length !== targetPlayers) {
      this.callbacks.onError(
        'ALL',
        `Tavolo incompleto (${this.room.players.length}/${targetPlayers}). Attendi altri giocatori o aggiungi dei Bot.`
      );
      return false;
    }

    const countError = validatePlayerCountForGame(
      this.room.settings.gameType,
      this.room.players.length
    );
    if (countError) {
      this.callbacks.onError('ALL', countError);
      return false;
    }

    this.cancelAsyncWork();
    this.reindexPlayers();
    this.engine = createGameEngine(
      this.room.settings.gameType,
      this.room.players,
      this.room.settings.variants
    );
    this.engine.start();
    this.room.status = 'playing';
    this.emitCurrentStateToAll();
    this.maybeRunNextBot();
    return true;
  }

  public rematch(): void {
    this.startGame();
  }

  public returnToLobby(): void {
    this.cancelAsyncWork();
    this.engine = null;
    this.room.status = 'lobby';
    this.emitCurrentStateToAll();
  }

  public handleAction(playerId: string, action: GameAction): void {
    if (!this.engine || this.room.status !== 'playing') {
      this.callbacks.onError(playerId, 'Nessuna partita attiva.');
      return;
    }
    this.applyAction(playerId, action);
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelAsyncWork();
  }

  private applyAction(playerId: string, action: GameAction): void {
    if (!this.engine) return;
    const res = this.engine.handleAction(playerId, action);
    if (!res.ok) {
      this.callbacks.onError(playerId, res.error ?? 'Mossa non valida.');
      return;
    }

    this.thinkingBotId = null;
    this.emitCurrentStateToAll();

    if (res.scheduleResolveMs && res.scheduleResolveMs > 0) {
      if (this.resolveTimer) clearTimeout(this.resolveTimer);
      const seq = this.matchSeq;
      this.resolveTimer = setTimeout(() => {
        this.resolveTimer = null;
        if (this.disposed || seq !== this.matchSeq || !this.engine) return;
        if (this.engine.resolvePendingTransition()) {
          this.emitCurrentStateToAll();
          this.maybeRunNextBot();
        }
      }, res.scheduleResolveMs);
    } else {
      this.maybeRunNextBot();
    }
  }

  private async maybeRunNextBot(): Promise<void> {
    if (this.disposed || this.botRunning || this.resolveTimer) return;
    if (!this.engine || this.room.status !== 'playing') return;

    const phase = this.engine.getPhase();
    if (phase === 'game_over' || phase === 'round_over' || phase === 'trick_resolve') {
      return;
    }

    // Find first bot that currently has at least one legal action
    const bot = this.room.players.find(
      (p) => p.isBot && (this.engine?.getLegalActions(p.id).length ?? 0) > 0
    );
    if (!bot) return;

    const difficulty: BotDifficulty = bot.botDifficulty ?? 'medium';
    const seq = this.matchSeq;
    const engineRef = this.engine;

    this.botRunning = true;
    this.thinkingBotId = bot.id;
    this.emitCurrentStateToAll();

    const isScopa = this.room.settings.gameType === 'scopa';
    try {
      const action = await chooseBotActionAsync(engineRef, bot.id, difficulty, {
        iterations: difficulty === 'expert' ? 160 : undefined,
        timeBudgetMs: difficulty === 'expert' ? 520 : undefined,
        minDelayMs: isScopa ? 800 : difficulty === 'expert' ? 1500 : 1450,
        maxDelayMs: isScopa ? 1050 : difficulty === 'expert' ? 2150 : 2000,
        shouldAbort: () => this.disposed || seq !== this.matchSeq || this.engine !== engineRef,
      });

      this.botRunning = false;
      this.thinkingBotId = null;

      if (this.disposed || seq !== this.matchSeq || this.engine !== engineRef) {
        return;
      }

      if (action) {
        this.applyAction(bot.id, action);
      } else {
        this.emitCurrentStateToAll();
      }
    } catch {
      this.botRunning = false;
      this.thinkingBotId = null;
      if (!this.disposed && seq === this.matchSeq) {
        this.emitCurrentStateToAll();
      }
    }
  }

  private cancelAsyncWork(): void {
    this.matchSeq += 1;
    this.botRunning = false;
    this.thinkingBotId = null;
    if (this.resolveTimer) {
      clearTimeout(this.resolveTimer);
      this.resolveTimer = null;
    }
  }

  private reindexPlayers(): void {
    const isTeamGame =
      this.room.players.length === 4 &&
      (this.room.settings.gameType === 'briscola' ||
        this.room.settings.gameType === 'scopa' ||
        this.room.settings.gameType === 'tressette');
    this.room.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.isHost = p.id === this.room.hostId;
      p.team = isTeamGame ? ((idx % 2) as 0 | 1) : undefined;
    });
  }
}
