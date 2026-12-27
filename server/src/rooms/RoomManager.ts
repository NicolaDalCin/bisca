import { Server, Socket } from 'socket.io';
import {
  ClientToServerEvents,
  GameAction,
  Player,
  PlayerMediaState,
  RoomPublicState,
  RoomSettings,
  ServerToClientEvents,
} from '@bisca/shared';
import { BaseGameEngine } from '../engine/BaseGameEngine';
import { createGameEngine, validatePlayerCountForGame } from '../engine/GameFactory';

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type TypedServer = Server<ClientToServerEvents, ServerToClientEvents>;

interface InternalRoom {
  code: string;
  status: 'lobby' | 'playing';
  hostId: string;
  players: Player[];
  settings: RoomSettings;
  createdAt: number;
  engine: BaseGameEngine | null;
  resolveTimer: NodeJS.Timeout | null;
  botTimer: NodeJS.Timeout | null;
  cleanupTimer: NodeJS.Timeout | null;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOT_AVATARS = [
  { name: 'Bot Beppe', color: '#D97706', icon: '♠' },
  { name: 'Bot Gina', color: '#059669', icon: '♦' },
  { name: 'Bot Toni', color: '#DC2626', icon: '♣' },
];

export class RoomManager {
  private io: TypedServer;
  private rooms: Map<string, InternalRoom> = new Map();
  /** socket.id -> { roomCode, playerId } */
  private socketToPlayer: Map<string, { roomCode: string; playerId: string }> = new Map();
  /** `${roomCode}:${playerId}` -> socket.id */
  private playerToSocket: Map<string, string> = new Map();

  constructor(io: TypedServer) {
    this.io = io;
  }

  public registerSocket(socket: TypedSocket): void {
    socket.on('room:create', (payload, ack) => {
      try {
        const nickname = payload.nickname?.trim().slice(0, 20);
        if (!nickname) {
          ack({ ok: false, error: 'Inserisci un nickname valido.' });
          return;
        }
        const code = this.generateUniqueCode();
        const host: Player = {
          id: payload.playerId,
          nickname,
          avatarColor: payload.avatarColor || '#059669',
          avatarIcon: payload.avatarIcon || nickname[0].toUpperCase(),
          seatIndex: 0,
          connected: true,
          isHost: true,
          mediaState: { audioEnabled: false, videoEnabled: false },
        };

        const room: InternalRoom = {
          code,
          status: 'lobby',
          hostId: host.id,
          players: [host],
          settings: {
            gameType: 'briscola',
            variants: {
              maxPlayers: 2,
              briscolaBestOf: 1,
              scopaTargetScore: 11,
              tressetteTargetScore: 21,
              durakDeckSize: 36,
              biscaMaxCards: 5,
              biscaPattern: 'up-down',
            },
          },
          createdAt: Date.now(),
          engine: null,
          resolveTimer: null,
          botTimer: null,
          cleanupTimer: null,
        };

        this.rooms.set(code, room);
        this.bindSocketToRoom(socket, room, host.id);
        ack({ ok: true, roomCode: code });
        this.broadcastRoomState(room);
      } catch (err) {
        ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('room:join', (payload, ack) => {
      try {
        const code = payload.roomCode?.trim().toUpperCase();
        const room = this.rooms.get(code);
        if (!room) {
          ack({ ok: false, error: `Stanza "${code}" non trovata.` });
          return;
        }

        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }

        // Reconnect existing player by persistent playerId
        const existing = room.players.find((p) => p.id === payload.playerId);
        if (existing) {
          existing.connected = true;
          if (payload.nickname?.trim()) {
            existing.nickname = payload.nickname.trim().slice(0, 20);
          }
          if (payload.avatarColor) existing.avatarColor = payload.avatarColor;
          if (payload.avatarIcon) existing.avatarIcon = payload.avatarIcon;

          this.bindSocketToRoom(socket, room, existing.id);
          ack({ ok: true, room: this.toPublicState(room) });
          this.broadcastRoomState(room);

          // Immediately sync active game view on reconnect!
          if (room.status === 'playing' && room.engine) {
            socket.emit('game:state', room.engine.getClientView(existing.id));
          }
          return;
        }

        if (room.status !== 'lobby') {
          ack({ ok: false, error: 'La partita è già in corso.' });
          return;
        }

        if (room.players.length >= room.settings.variants.maxPlayers) {
          ack({ ok: false, error: 'La stanza è al completo.' });
          return;
        }

        const nickname = payload.nickname?.trim().slice(0, 20);
        if (!nickname) {
          ack({ ok: false, error: 'Inserisci un nickname valido.' });
          return;
        }

        const newPlayer: Player = {
          id: payload.playerId,
          nickname,
          avatarColor: payload.avatarColor || '#D97706',
          avatarIcon: payload.avatarIcon || nickname[0].toUpperCase(),
          seatIndex: room.players.length,
          connected: true,
          isHost: false,
          mediaState: { audioEnabled: false, videoEnabled: false },
        };

        room.players.push(newPlayer);
        this.reindexPlayers(room);
        this.bindSocketToRoom(socket, room, newPlayer.id);
        ack({ ok: true, room: this.toPublicState(room) });
        this.broadcastRoomState(room);
      } catch (err) {
        ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('room:leave', ({ roomCode, playerId }) => {
      const code = roomCode?.toUpperCase();
      const room = this.rooms.get(code);
      if (!room) return;
      this.removePlayerFromRoom(socket, room, playerId);
    });

    socket.on('room:update-settings', ({ roomCode, settings }) => {
      const room = this.getAuthorizedRoom(socket, roomCode, true);
      if (!room || room.status !== 'lobby') return;

      // Enforce valid maxPlayers for the selected game
      let maxPlayers = settings.variants.maxPlayers;
      if (
        (settings.gameType === 'briscola' ||
          settings.gameType === 'scopa' ||
          settings.gameType === 'tressette') &&
        maxPlayers === 3
      ) {
        maxPlayers = 4;
      }

      // Trim bots if maxPlayers reduced
      while (room.players.length > maxPlayers) {
        const botIdx = room.players.findIndex((p) => p.isBot);
        if (botIdx >= 0) {
          room.players.splice(botIdx, 1);
        } else {
          maxPlayers = room.players.length as 2 | 3 | 4;
          break;
        }
      }

      room.settings = {
        gameType: settings.gameType,
        variants: {
          ...room.settings.variants,
          ...settings.variants,
          maxPlayers,
        },
      };
      this.reindexPlayers(room);
      this.broadcastRoomState(room);
    });

    socket.on('room:add-bot', ({ roomCode }) => {
      const room = this.getAuthorizedRoom(socket, roomCode, true);
      if (!room || room.status !== 'lobby') return;
      if (room.players.length >= room.settings.variants.maxPlayers) return;

      const existingBots = room.players.filter((p) => p.isBot).length;
      const preset = BOT_AVATARS[existingBots % BOT_AVATARS.length];
      const botPlayer: Player = {
        id: `bot-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        nickname: preset.name,
        avatarColor: preset.color,
        avatarIcon: preset.icon,
        seatIndex: room.players.length,
        connected: true,
        isHost: false,
        isBot: true,
        mediaState: { audioEnabled: false, videoEnabled: false },
      };

      room.players.push(botPlayer);
      this.reindexPlayers(room);
      this.broadcastRoomState(room);
    });

    socket.on('room:remove-bot', ({ roomCode, botId }) => {
      const room = this.getAuthorizedRoom(socket, roomCode, true);
      if (!room || room.status !== 'lobby') return;
      const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
      if (idx >= 0) {
        room.players.splice(idx, 1);
        this.reindexPlayers(room);
        this.broadcastRoomState(room);
      }
    });

    socket.on('room:media-state', ({ roomCode, mediaState }) => {
      const info = this.socketToPlayer.get(socket.id);
      if (!info || info.roomCode !== roomCode.toUpperCase()) return;
      const room = this.rooms.get(info.roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === info.playerId);
      if (!player) return;

      player.mediaState = {
        audioEnabled: Boolean((mediaState as PlayerMediaState).audioEnabled),
        videoEnabled: Boolean((mediaState as PlayerMediaState).videoEnabled),
      };
      this.broadcastRoomState(room);
    });

    socket.on('game:start', ({ roomCode }, ack) => {
      const room = this.getAuthorizedRoom(socket, roomCode, true);
      if (!room) {
        ack?.({ ok: false, error: 'Solo l’host può avviare la partita.' });
        return;
      }

      const countError = validatePlayerCountForGame(
        room.settings.gameType,
        room.players.length
      );
      if (countError) {
        ack?.({ ok: false, error: countError });
        socket.emit('room:error', { message: countError });
        return;
      }

      this.startMatch(room);
      ack?.({ ok: true });
    });

    socket.on('game:action', ({ roomCode, action }, ack) => {
      const info = this.socketToPlayer.get(socket.id);
      if (!info || info.roomCode !== roomCode.toUpperCase()) {
        ack?.({ ok: false, error: 'Non sei connesso a questa stanza.' });
        return;
      }
      const room = this.rooms.get(info.roomCode);
      if (!room || !room.engine || room.status !== 'playing') {
        ack?.({ ok: false, error: 'Nessuna partita attiva.' });
        return;
      }

      const result = this.applyAction(room, info.playerId, action);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error ?? 'Mossa non valida.' });
        socket.emit('room:error', { message: result.error ?? 'Mossa non valida.' });
        return;
      }
      ack?.({ ok: true });
    });

    socket.on('game:rematch', ({ roomCode }) => {
      const room = this.getAuthorizedRoom(socket, roomCode, true);
      if (!room) return;
      this.startMatch(room);
    });

    socket.on('game:return-lobby', ({ roomCode }) => {
      const room = this.getAuthorizedRoom(socket, roomCode, true);
      if (!room) return;
      this.clearTimers(room);
      room.engine = null;
      room.status = 'lobby';
      this.broadcastRoomState(room);
    });

    // WebRTC Signaling Relay (Offer / Answer / ICE Candidate)
    socket.on('webrtc:offer', (payload) => {
      this.relayWebRTCSignal(socket, 'webrtc:offer', payload);
    });
    socket.on('webrtc:answer', (payload) => {
      this.relayWebRTCSignal(socket, 'webrtc:answer', payload);
    });
    socket.on('webrtc:ice-candidate', (payload) => {
      this.relayWebRTCSignal(socket, 'webrtc:ice-candidate', payload);
    });

    socket.on('disconnect', () => {
      const info = this.socketToPlayer.get(socket.id);
      if (!info) return;
      this.socketToPlayer.delete(socket.id);

      const mapKey = this.playerSocketKey(info.roomCode, info.playerId);
      // Only mark disconnected if this socket is still the active socket for that player
      if (this.playerToSocket.get(mapKey) === socket.id) {
        this.playerToSocket.delete(mapKey);
        const room = this.rooms.get(info.roomCode);
        if (!room) return;
        const player = room.players.find((p) => p.id === info.playerId);
        if (player) {
          player.connected = false;
          this.io.to(room.code).emit('webrtc:peer-left', { playerId: player.id });
          this.broadcastRoomState(room);
        }
        this.scheduleRoomCleanupIfEmpty(room);
      }
    });
  }

  private startMatch(room: InternalRoom): void {
    this.clearTimers(room);
    this.reindexPlayers(room);
    room.engine = createGameEngine(
      room.settings.gameType,
      room.players,
      room.settings.variants
    );
    room.engine.start();
    room.status = 'playing';
    this.broadcastRoomState(room);
    this.broadcastGameState(room);
    this.scheduleBotTurnIfNeeded(room);
  }

  private applyAction(room: InternalRoom, playerId: string, action: GameAction) {
    if (!room.engine) return { ok: false, error: 'Engine mancante.' };
    const res = room.engine.handleAction(playerId, action);
    if (!res.ok) return res;

    this.broadcastGameState(room);

    if (res.scheduleResolveMs && res.scheduleResolveMs > 0) {
      if (room.resolveTimer) clearTimeout(room.resolveTimer);
      room.resolveTimer = setTimeout(() => {
        room.resolveTimer = null;
        if (!room.engine) return;
        if (room.engine.resolvePendingTransition()) {
          this.broadcastGameState(room);
          this.scheduleBotTurnIfNeeded(room);
        }
      }, res.scheduleResolveMs);
    } else {
      this.scheduleBotTurnIfNeeded(room);
    }

    return res;
  }

  private scheduleBotTurnIfNeeded(room: InternalRoom): void {
    if (!room.engine || room.status !== 'playing') return;
    if (room.resolveTimer) return;
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }

    const phase = room.engine.getPhase();
    if (phase === 'game_over' || phase === 'round_over' || phase === 'trick_resolve') {
      return;
    }

    // Check if any bot has a valid move right now
    for (const player of room.players) {
      if (!player.isBot) continue;
      const botAction = room.engine.chooseBotAction(player.id);
      if (botAction) {
        room.botTimer = setTimeout(() => {
          room.botTimer = null;
          if (!room.engine || room.status !== 'playing') return;
          const freshAction = room.engine.chooseBotAction(player.id);
          if (freshAction) {
            this.applyAction(room, player.id, freshAction);
          }
        }, 700);
        return;
      }
    }
  }

  private relayWebRTCSignal(
    socket: TypedSocket,
    event: 'webrtc:offer' | 'webrtc:answer' | 'webrtc:ice-candidate',
    payload: {
      roomCode: string;
      targetPlayerId: string;
      sdp?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
    }
  ): void {
    const info = this.socketToPlayer.get(socket.id);
    if (!info || info.roomCode !== payload.roomCode.toUpperCase()) return;

    const targetSocketId = this.playerToSocket.get(
      this.playerSocketKey(info.roomCode, payload.targetPlayerId)
    );
    if (!targetSocketId) return;

    this.io.to(targetSocketId).emit(event, {
      ...payload,
      fromPlayerId: info.playerId,
    });
  }

  private bindSocketToRoom(socket: TypedSocket, room: InternalRoom, playerId: string): void {
    socket.join(room.code);
    this.socketToPlayer.set(socket.id, { roomCode: room.code, playerId });
    this.playerToSocket.set(this.playerSocketKey(room.code, playerId), socket.id);
  }

  private removePlayerFromRoom(socket: TypedSocket, room: InternalRoom, playerId: string): void {
    socket.leave(room.code);
    this.socketToPlayer.delete(socket.id);
    this.playerToSocket.delete(this.playerSocketKey(room.code, playerId));
    this.io.to(room.code).emit('webrtc:peer-left', { playerId });

    if (room.status === 'lobby') {
      room.players = room.players.filter((p) => p.id !== playerId);
      const humansLeft = room.players.filter((p) => !p.isBot);
      if (humansLeft.length === 0) {
        this.clearTimers(room);
        this.rooms.delete(room.code);
        return;
      }
      if (room.hostId === playerId) {
        room.hostId = humansLeft[0].id;
      }
      this.reindexPlayers(room);
      this.broadcastRoomState(room);
    } else {
      const player = room.players.find((p) => p.id === playerId);
      if (player) {
        player.connected = false;
        this.broadcastRoomState(room);
      }
      this.scheduleRoomCleanupIfEmpty(room);
    }
  }

  private scheduleRoomCleanupIfEmpty(room: InternalRoom): void {
    const anyHumanConnected = room.players.some((p) => !p.isBot && p.connected);
    if (!anyHumanConnected) {
      if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
      room.cleanupTimer = setTimeout(() => {
        const stillEmpty = !room.players.some((p) => !p.isBot && p.connected);
        if (stillEmpty) {
          this.clearTimers(room);
          this.rooms.delete(room.code);
        }
      }, 10 * 60 * 1000); // Keep room alive 10 min for reconnection
    }
  }

  private getAuthorizedRoom(
    socket: TypedSocket,
    roomCode: string,
    requireHost: boolean
  ): InternalRoom | null {
    const info = this.socketToPlayer.get(socket.id);
    const code = roomCode?.toUpperCase();
    if (!info || info.roomCode !== code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    if (requireHost && room.hostId !== info.playerId) return null;
    return room;
  }

  private reindexPlayers(room: InternalRoom): void {
    const isTeamGame =
      room.players.length === 4 &&
      (room.settings.gameType === 'briscola' ||
        room.settings.gameType === 'scopa' ||
        room.settings.gameType === 'tressette');
    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.isHost = p.id === room.hostId;
      p.team = isTeamGame ? ((idx % 2) as 0 | 1) : undefined;
    });
  }

  private toPublicState(room: InternalRoom): RoomPublicState {
    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      players: room.players.map((p) => ({ ...p, mediaState: { ...p.mediaState } })),
      settings: {
        gameType: room.settings.gameType,
        variants: { ...room.settings.variants },
      },
      createdAt: room.createdAt,
    };
  }

  private broadcastRoomState(room: InternalRoom): void {
    this.io.to(room.code).emit('room:state', this.toPublicState(room));
  }

  private broadcastGameState(room: InternalRoom): void {
    if (!room.engine) return;
    for (const player of room.players) {
      if (player.isBot) continue;
      const socketId = this.playerToSocket.get(this.playerSocketKey(room.code, player.id));
      if (!socketId) continue;
      this.io.to(socketId).emit('game:state', room.engine.getClientView(player.id));
    }
  }

  private clearTimers(room: InternalRoom): void {
    if (room.resolveTimer) {
      clearTimeout(room.resolveTimer);
      room.resolveTimer = null;
    }
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
  }

  private playerSocketKey(roomCode: string, playerId: string): string {
    return `${roomCode}:${playerId}`;
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `B${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }
}
