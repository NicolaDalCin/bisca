import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  ClientToServerEvents,
  GameAction,
  GameClientView,
  PlayerMediaState,
  RoomPublicState,
  RoomSettings,
  ServerToClientEvents,
} from '@bisca/shared';
import { isLocalOrPlaceholderUrl, LocalPlayerProfile } from '../lib/storage';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function useRoomSocket(roomCode: string, profile: LocalPlayerProfile | null) {
  const socketRef = useRef<TypedClientSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [gameView, setGameView] = useState<GameClientView | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [joining, setJoining] = useState(true);

  useEffect(() => {
    if (!profile || !roomCode) return;

    if (!profile.serverUrl || isLocalOrPlaceholderUrl(profile.serverUrl)) {
      setConnected(false);
      setJoining(false);
      setErrorMessage(
        'Nessun server multiplayer cloud configurato. Imposta un URL HTTPS pubblico dalla schermata Home.'
      );
      return;
    }

    const socket: TypedClientSocket = io(profile.serverUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 4000,
    });

    socketRef.current = socket;

    const joinRoom = () => {
      setJoining(true);
      socket.emit(
        'room:join',
        {
          roomCode: roomCode.toUpperCase(),
          playerId: profile.playerId,
          nickname: profile.nickname || 'Giocatore',
          avatarColor: profile.avatarColor,
          avatarIcon: profile.avatarIcon,
        },
        (res) => {
          setJoining(false);
          if (res.ok) {
            setRoom(res.room);
            setErrorMessage(null);
          } else {
            setErrorMessage(res.error);
          }
        }
      );
    };

    socket.on('connect', () => {
      setConnected(true);
      joinRoom();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('connect_error', () => {
      setConnected(false);
      setJoining(false);
      setErrorMessage(`Impossibile connettersi al server (${profile.serverUrl})`);
    });

    socket.on('room:state', (nextRoom) => {
      setRoom(nextRoom);
      if (nextRoom.status === 'lobby') {
        setGameView(null);
      }
    });

    socket.on('game:state', (nextView) => {
      setGameView(nextView);
    });

    socket.on('room:error', ({ message }) => {
      setErrorMessage(message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomCode, profile]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const updateSettings = useCallback(
    (settings: RoomSettings) => {
      socketRef.current?.emit('room:update-settings', { roomCode, settings });
    },
    [roomCode]
  );

  const addBot = useCallback(() => {
    socketRef.current?.emit('room:add-bot', { roomCode });
  }, [roomCode]);

  const removeBot = useCallback(
    (botId: string) => {
      socketRef.current?.emit('room:remove-bot', { roomCode, botId });
    },
    [roomCode]
  );

  const startGame = useCallback(() => {
    socketRef.current?.emit('game:start', { roomCode }, (res) => {
      if (res && !res.ok) {
        setErrorMessage(res.error);
      }
    });
  }, [roomCode]);

  const sendAction = useCallback(
    (action: GameAction) => {
      socketRef.current?.emit('game:action', { roomCode, action }, (res) => {
        if (res && !res.ok) {
          setErrorMessage(res.error);
        }
      });
    },
    [roomCode]
  );

  const rematch = useCallback(() => {
    socketRef.current?.emit('game:rematch', { roomCode });
  }, [roomCode]);

  const returnToLobby = useCallback(() => {
    socketRef.current?.emit('game:return-lobby', { roomCode });
  }, [roomCode]);

  const leaveRoom = useCallback(() => {
    if (profile) {
      socketRef.current?.emit('room:leave', { roomCode, playerId: profile.playerId });
    }
  }, [roomCode, profile]);

  const emitMediaState = useCallback(
    (mediaState: PlayerMediaState) => {
      socketRef.current?.emit('room:media-state', { roomCode, mediaState });
    },
    [roomCode]
  );

  return {
    socketRef,
    connected,
    joining,
    room,
    gameView,
    errorMessage,
    clearError,
    updateSettings,
    addBot,
    removeBot,
    startGame,
    sendAction,
    rematch,
    returnToLobby,
    leaveRoom,
    emitMediaState,
  };
}
