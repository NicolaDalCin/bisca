import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BiscaAssoDenariRule,
  BotDifficulty,
  GameAction,
  GameClientView,
  GameType,
  P2PClientMessage,
  P2PHostMessage,
  P2PSignalingEnvelope,
  PlayerCount,
  PlayerMediaState,
  RoomPublicState,
  RoomSettings,
} from '@bisca/shared';
import { LocalPlayerProfile } from '../lib/storage';
import { LocalRoomController } from './LocalRoomController';
import { SignalingClient, SignalingStatus } from './SignalingClient';
import {
  buildIceServers,
  isNativeWebRTCAvailable,
  waitForIceGatheringComplete,
  WebRTCNative,
} from './webrtcNative';

export type SessionMode = 'host' | 'client';

export type P2PStatus =
  | 'offline-ready'
  | 'signaling-online'
  | 'connecting-host'
  | 'connected-p2p'
  | 'reconnecting';

export interface QuickStartConfig {
  gameType: GameType;
  maxPlayers: PlayerCount;
  botDifficulty: BotDifficulty;
  biscaAssoDenariRule?: BiscaAssoDenariRule;
  autostart?: boolean;
}

interface HostPeerLink {
  pc: any;
  dc: any | null;
}

export function useP2PSession({
  roomCode,
  mode,
  profile,
  quickStart,
}: {
  roomCode: string;
  mode: SessionMode;
  profile: LocalPlayerProfile | null;
  quickStart?: QuickStartConfig;
}) {
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [gameView, setGameView] = useState<GameClientView | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [joining, setJoining] = useState(mode === 'client');
  const [p2pStatus, setP2pStatus] = useState<P2PStatus>(
    mode === 'host' ? 'offline-ready' : 'connecting-host'
  );
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);
  const [localStream, setLocalStream] = useState<any | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, any>>({});
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const controllerRef = useRef<LocalRoomController | null>(null);
  const signalingRef = useRef<SignalingClient | null>(null);
  const hostPeersRef = useRef<Map<string, HostPeerLink>>(new Map());
  const clientPcRef = useRef<any | null>(null);
  const clientDcRef = useRef<any | null>(null);
  const localStreamRef = useRef<any | null>(null);
  const myIdRef = useRef<string>('');
  const quickAppliedRef = useRef(false);

  const updatePeerCount = useCallback(() => {
    let openCount = 0;
    hostPeersRef.current.forEach((link) => {
      if (link.dc && link.dc.readyState === 'open') openCount += 1;
    });
    setConnectedPeersCount(openCount);
  }, []);

  const sendToHostPeer = useCallback((peerId: string, msg: P2PHostMessage) => {
    const link = hostPeersRef.current.get(peerId);
    if (!link?.dc || link.dc.readyState !== 'open') return;
    try {
      link.dc.send(JSON.stringify(msg));
    } catch {
      // ignore transient closed channel
    }
  }, []);

  const broadcastFromHost = useCallback(
    (msg: P2PHostMessage) => {
      hostPeersRef.current.forEach((link) => {
        if (link.dc && link.dc.readyState === 'open') {
          try {
            link.dc.send(JSON.stringify(msg));
          } catch {
            // ignore
          }
        }
      });
    },
    []
  );

  const sendToHost = useCallback((msg: P2PClientMessage) => {
    const dc = clientDcRef.current;
    if (!dc || dc.readyState !== 'open') return;
    try {
      dc.send(JSON.stringify(msg));
    } catch {
      // ignore
    }
  }, []);

  const attachLocalTracks = useCallback((pc: any) => {
    const stream = localStreamRef.current;
    if (!stream || !pc) return;
    const senders: any[] = pc.getSenders?.() ?? [];
    const existingTrackIds = new Set(senders.map((s) => s.track?.id).filter(Boolean));
    stream.getTracks?.().forEach((track: any) => {
      if (!existingTrackIds.has(track.id)) {
        try {
          pc.addTrack(track, stream);
        } catch {
          // ignore duplicate track
        }
      }
    });
  }, []);

  const cleanupHostPeer = useCallback(
    (peerId: string) => {
      const link = hostPeersRef.current.get(peerId);
      if (link) {
        try {
          link.dc?.close();
        } catch {
          // ignore
        }
        try {
          link.pc?.close();
        } catch {
          // ignore
        }
        hostPeersRef.current.delete(peerId);
      }
      setRemoteStreams((prev) => {
        if (!(peerId in prev)) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      updatePeerCount();
    },
    [updatePeerCount]
  );

  // MAIN HOST / CLIENT LIFECYCLE
  useEffect(() => {
    if (!profile || !roomCode) return;
    myIdRef.current = profile.playerId;

    // ------------------------------------------------------------
    // HOST MODE (works 100% offline + accepts P2P WebRTC clients)
    // ------------------------------------------------------------
    if (mode === 'host') {
      const initialSettings: RoomSettings = quickStart
        ? {
            gameType: quickStart.gameType,
            variants: {
              maxPlayers: quickStart.maxPlayers,
              briscolaBestOf: 1,
              scopaTargetScore: 11,
              tressetteTargetScore: 21,
              durakDeckSize: 36,
              biscaMaxCards: 5,
              biscaPattern: 'up-down',
              biscaAssoDenariRule: quickStart.biscaAssoDenariRule ?? 'highest',
            },
          }
        : {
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

      const controller = new LocalRoomController(
        roomCode,
        {
          id: profile.playerId,
          nickname: profile.nickname || 'Tu',
          avatarColor: profile.avatarColor,
          avatarIcon: profile.avatarIcon,
        },
        initialSettings,
        {
          onRoomState: (nextRoom) => {
            setRoom(nextRoom);
            if (nextRoom.status === 'lobby') {
              setGameView(null);
            }
            broadcastFromHost({ type: 'room-state', room: nextRoom });
          },
          onGameView: (targetPlayerId, view) => {
            if (targetPlayerId === profile.playerId) {
              setGameView(view);
            } else {
              sendToHostPeer(targetPlayerId, { type: 'game-state', view });
            }
          },
          onError: (targetPlayerId, msg) => {
            if (targetPlayerId === 'ALL' || targetPlayerId === profile.playerId) {
              setErrorMessage(msg);
            }
            if (targetPlayerId === 'ALL') {
              broadcastFromHost({ type: 'error', message: msg });
            } else if (targetPlayerId !== profile.playerId) {
              sendToHostPeer(targetPlayerId, { type: 'error', message: msg });
            }
          },
        }
      );

      controllerRef.current = controller;
      setJoining(false);
      setP2pStatus('offline-ready');

      if (quickStart && !quickAppliedRef.current) {
        quickAppliedRef.current = true;
        controller.fillRemainingWithBots(quickStart.botDifficulty);
        if (quickStart.autostart) {
          controller.startGame();
        } else {
          controller.emitCurrentStateToAll();
        }
      } else {
        controller.emitCurrentStateToAll();
      }

      // Open public WebRTC signaling relay in background (never blocks offline play)
      if (isNativeWebRTCAvailable && WebRTCNative) {
        const handleHostSignal = async (env: P2PSignalingEnvelope) => {
          if (env.kind !== 'offer' || env.toPeerId !== 'HOST' || !WebRTCNative) return;
          const peerId = env.fromPeerId;
          cleanupHostPeer(peerId);

          try {
            const pc = new WebRTCNative.RTCPeerConnection({ iceServers: buildIceServers() });
            const link: HostPeerLink = { pc, dc: null };
            hostPeersRef.current.set(peerId, link);
            attachLocalTracks(pc);

            pc.ontrack = (event: any) => {
              const stream = event.streams?.[0];
              if (stream) {
                setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
              }
            };

            pc.ondatachannel = (event: any) => {
              const dc = event.channel;
              link.dc = dc;

              dc.onopen = () => {
                updatePeerCount();
                setP2pStatus('connected-p2p');
                if (env.playerMeta) {
                  const joinRes = controller.addOrReconnectRemotePlayer(env.playerMeta);
                  if (!joinRes.ok) {
                    sendToHostPeer(peerId, { type: 'error', message: joinRes.error });
                  }
                }
              };

              dc.onmessage = (msgEv: any) => {
                try {
                  const parsed = JSON.parse(String(msgEv.data)) as P2PClientMessage;
                  if (parsed.type === 'join') {
                    const joinRes = controller.addOrReconnectRemotePlayer(parsed.player);
                    if (!joinRes.ok) {
                      sendToHostPeer(peerId, { type: 'error', message: joinRes.error });
                    }
                  } else if (parsed.type === 'action') {
                    controller.handleAction(peerId, parsed.action);
                  } else if (parsed.type === 'media-state') {
                    controller.updateMediaState(peerId, parsed.mediaState);
                  } else if (parsed.type === 'leave') {
                    controller.markRemoteDisconnected(peerId);
                    cleanupHostPeer(peerId);
                  } else if (parsed.type === 'rtc-signal') {
                    // Handle direct media renegotiation offer/answer with Host
                    if (parsed.targetPlayerId === profile.playerId && parsed.sdp) {
                      handleRenegotiationSdp(pc, parsed.sdp, (answerSdp) => {
                        sendToHostPeer(peerId, {
                          type: 'rtc-signal',
                          fromPlayerId: profile.playerId,
                          sdp: answerSdp,
                        });
                      });
                    }
                  }
                } catch {
                  // ignore malformed data channel packet
                }
              };

              dc.onclose = () => {
                controller.markRemoteDisconnected(peerId);
                cleanupHostPeer(peerId);
              };
            };

            pc.onconnectionstatechange = () => {
              if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
                controller.markRemoteDisconnected(peerId);
                cleanupHostPeer(peerId);
              }
            };

            await pc.setRemoteDescription(new WebRTCNative.RTCSessionDescription(env.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await waitForIceGatheringComplete(pc, 1800);

            const finalAnswer = pc.localDescription ?? answer;
            await signalingRef.current?.send({
              kind: 'answer',
              fromPeerId: profile.playerId,
              toPeerId: peerId,
              sdp: { type: finalAnswer.type, sdp: finalAnswer.sdp },
            });
          } catch {
            cleanupHostPeer(peerId);
          }
        };

        const signaling = new SignalingClient(
          roomCode,
          profile.playerId,
          handleHostSignal,
          (status: SignalingStatus) => {
            if (hostPeersRef.current.size > 0) return;
            setP2pStatus(status === 'online' ? 'signaling-online' : 'offline-ready');
          }
        );
        signalingRef.current = signaling;
        signaling.connect();
      }

      return () => {
        signalingRef.current?.close();
        signalingRef.current = null;
        hostPeersRef.current.forEach((_, pid) => cleanupHostPeer(pid));
        controller.dispose();
        controllerRef.current = null;
        if (localStreamRef.current) {
          localStreamRef.current.getTracks?.().forEach((t: any) => t.stop());
          localStreamRef.current = null;
        }
      };
    }

    // ------------------------------------------------------------
    // CLIENT MODE (connects directly to Host phone over WebRTC P2P)
    // ------------------------------------------------------------
    if (!isNativeWebRTCAvailable || !WebRTCNative) {
      setJoining(false);
      setP2pStatus('reconnecting');
      setErrorMessage(
        'La connessione diretta P2P richiede la build APK Android (con modulo WebRTC nativo).'
      );
      return;
    }

    let cancelled = false;
    setJoining(true);
    setP2pStatus('connecting-host');
    setErrorMessage(null);

    const pc = new WebRTCNative.RTCPeerConnection({ iceServers: buildIceServers() });
    clientPcRef.current = pc;

    const dc = pc.createDataChannel('bisca', { ordered: true });
    clientDcRef.current = dc;

    pc.ontrack = (event: any) => {
      const stream = event.streams?.[0];
      if (stream) {
        setRemoteStreams((prev) => ({ ...prev, HOST: stream }));
      }
    };

    dc.onopen = () => {
      if (cancelled) return;
      setJoining(false);
      setP2pStatus('connected-p2p');
      setErrorMessage(null);
      setConnectedPeersCount(1);
      sendToHost({
        type: 'join',
        player: {
          id: profile.playerId,
          nickname: profile.nickname || 'Amico',
          avatarColor: profile.avatarColor,
          avatarIcon: profile.avatarIcon,
        },
      });
    };

    dc.onmessage = (event: any) => {
      try {
        const msg = JSON.parse(String(event.data)) as P2PHostMessage;
        if (msg.type === 'room-state') {
          setRoom(msg.room);
          if (msg.room.status === 'lobby') setGameView(null);
        } else if (msg.type === 'game-state') {
          setGameView(msg.view);
        } else if (msg.type === 'error') {
          setErrorMessage(msg.message);
        } else if (msg.type === 'rtc-signal' && msg.sdp) {
          handleRenegotiationSdp(pc, msg.sdp, (answerSdp) => {
            sendToHost({
              type: 'rtc-signal',
              targetPlayerId: msg.fromPlayerId,
              sdp: answerSdp,
            });
          });
        }
      } catch {
        // ignore malformed packet
      }
    };

    dc.onclose = () => {
      if (cancelled) return;
      setP2pStatus('reconnecting');
      setConnectedPeersCount(0);
      setErrorMessage('Connessione diretta con l’Host interrotta.');
    };

    const signaling = new SignalingClient(
      roomCode,
      profile.playerId,
      async (env: P2PSignalingEnvelope) => {
        if (cancelled || env.kind !== 'answer' || env.toPeerId !== profile.playerId || !WebRTCNative) {
          return;
        }
        try {
          await pc.setRemoteDescription(new WebRTCNative.RTCSessionDescription(env.sdp));
        } catch {
          // ignore duplicate answer
        }
      },
      async (status: SignalingStatus) => {
        if (cancelled || status !== 'online') return;
        if (pc.signalingState !== 'stable' || dc.readyState === 'open') return;
        try {
          const offer = await pc.createOffer({});
          await pc.setLocalDescription(offer);
          await waitForIceGatheringComplete(pc, 1800);
          const finalOffer = pc.localDescription ?? offer;
          await signaling.send({
            kind: 'offer',
            fromPeerId: profile.playerId,
            toPeerId: 'HOST',
            playerMeta: {
              id: profile.playerId,
              nickname: profile.nickname || 'Amico',
              avatarColor: profile.avatarColor,
              avatarIcon: profile.avatarIcon,
            },
            sdp: { type: finalOffer.type, sdp: finalOffer.sdp },
          });
        } catch {
          if (!cancelled) {
            setJoining(false);
            setErrorMessage('Impossibile contattare l’Host. Verifica il codice stanza e la connessione.');
          }
        }
      }
    );
    signalingRef.current = signaling;
    signaling.connect();

    const failTimer = setTimeout(() => {
      if (!cancelled && dc.readyState !== 'open') {
        setJoining(false);
        setP2pStatus('reconnecting');
        setErrorMessage(
          `Host della stanza #${roomCode} non trovato. Verifica che l’amico abbia la stanza aperta e che il codice sia corretto.`
        );
      }
    }, 14000);

    return () => {
      cancelled = true;
      clearTimeout(failTimer);
      signaling.close();
      signalingRef.current = null;
      try {
        dc.close();
      } catch {
        // ignore
      }
      try {
        pc.close();
      } catch {
        // ignore
      }
      clientDcRef.current = null;
      clientPcRef.current = null;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks?.().forEach((t: any) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, [
    roomCode,
    mode,
    profile,
    quickStart,
    attachLocalTracks,
    broadcastFromHost,
    cleanupHostPeer,
    sendToHost,
    sendToHostPeer,
    updatePeerCount,
  ]);

  const clearError = useCallback(() => setErrorMessage(null), []);
  const dismissMediaNotice = useCallback(() => setMediaNotice(null), []);

  // Room & Game Actions (Host executes locally; Client sends over DataChannel)
  const updateSettings = useCallback(
    (settings: RoomSettings) => {
      if (mode === 'host') controllerRef.current?.updateSettings(settings);
    },
    [mode]
  );

  const addBot = useCallback(
    (difficulty?: BotDifficulty) => {
      if (mode === 'host') {
        controllerRef.current?.addBot(difficulty ?? profile?.defaultBotDifficulty ?? 'medium');
      }
    },
    [mode, profile?.defaultBotDifficulty]
  );

  const setBotDifficulty = useCallback(
    (botId: string, difficulty: BotDifficulty) => {
      if (mode === 'host') controllerRef.current?.setBotDifficulty(botId, difficulty);
    },
    [mode]
  );

  const removeBot = useCallback(
    (botId: string) => {
      if (mode === 'host') controllerRef.current?.removeBot(botId);
    },
    [mode]
  );

  const startGame = useCallback(() => {
    if (mode === 'host') controllerRef.current?.startGame();
  }, [mode]);

  const sendAction = useCallback(
    (action: GameAction) => {
      if (!profile) return;
      if (mode === 'host') {
        controllerRef.current?.handleAction(profile.playerId, action);
      } else {
        sendToHost({ type: 'action', action });
      }
    },
    [mode, profile, sendToHost]
  );

  const rematch = useCallback(() => {
    if (mode === 'host') controllerRef.current?.rematch();
  }, [mode]);

  const returnToLobby = useCallback(() => {
    if (mode === 'host') controllerRef.current?.returnToLobby();
  }, [mode]);

  const leaveRoom = useCallback(() => {
    if (mode === 'client') {
      sendToHost({ type: 'leave' });
    }
    signalingRef.current?.close();
    controllerRef.current?.dispose();
  }, [mode, sendToHost]);

  // Audio/Video toggle over existing P2P PeerConnections
  const ensureLocalMedia = useCallback(
    async (wantAudio: boolean, wantVideo: boolean) => {
      if (!WebRTCNative || !WebRTCNative.mediaDevices) {
        setMediaNotice(
          'Video/Audio WebRTC attivo solo nella build APK nativa Android (non disponibile qui).'
        );
        return;
      }

      try {
        if (!localStreamRef.current) {
          const stream = await WebRTCNative.mediaDevices.getUserMedia({
            audio: true,
            video: {
              facingMode: 'user',
              width: { ideal: 320 },
              height: { ideal: 320 },
              frameRate: { ideal: 18 },
            },
          });
          localStreamRef.current = stream;
          setLocalStream(stream);
        }

        const stream = localStreamRef.current;
        stream.getAudioTracks?.().forEach((t: any) => {
          t.enabled = wantAudio;
        });
        stream.getVideoTracks?.().forEach((t: any) => {
          t.enabled = wantVideo;
        });

        setAudioEnabled(wantAudio);
        setVideoEnabled(wantVideo);
        setMediaNotice(null);

        const nextMedia: PlayerMediaState = {
          audioEnabled: wantAudio,
          videoEnabled: wantVideo,
        };

        if (mode === 'host' && profile) {
          controllerRef.current?.updateMediaState(profile.playerId, nextMedia);
          // Renegotiate media tracks with all connected guests over DataChannel
          hostPeersRef.current.forEach(async (link, peerId) => {
            if (!link.pc || !link.dc || link.dc.readyState !== 'open') return;
            try {
              attachLocalTracks(link.pc);
              const offer = await link.pc.createOffer({});
              await link.pc.setLocalDescription(offer);
              sendToHostPeer(peerId, {
                type: 'rtc-signal',
                fromPlayerId: profile.playerId,
                sdp: { type: offer.type, sdp: offer.sdp },
              });
            } catch {
              // ignore transient renegotiation race
            }
          });
        } else {
          sendToHost({ type: 'media-state', mediaState: nextMedia });
          const pc = clientPcRef.current;
          if (pc && clientDcRef.current?.readyState === 'open' && room) {
            try {
              attachLocalTracks(pc);
              const offer = await pc.createOffer({});
              await pc.setLocalDescription(offer);
              sendToHost({
                type: 'rtc-signal',
                targetPlayerId: room.hostId,
                sdp: { type: offer.type, sdp: offer.sdp },
              });
            } catch {
              // ignore transient renegotiation race
            }
          }
        }
      } catch {
        setMediaNotice('Permesso fotocamera o microfono negato sul dispositivo.');
      }
    },
    [attachLocalTracks, mode, profile, room, sendToHost, sendToHostPeer]
  );

  const toggleAudio = useCallback(() => {
    ensureLocalMedia(!audioEnabled, videoEnabled);
  }, [audioEnabled, videoEnabled, ensureLocalMedia]);

  const toggleVideo = useCallback(() => {
    ensureLocalMedia(audioEnabled, !videoEnabled);
  }, [audioEnabled, videoEnabled, ensureLocalMedia]);

  // Map Host remote stream to hostId for PlayerSeat lookup in client mode
  const mappedRemoteStreams: Record<string, any> =
    mode === 'client' && room && remoteStreams.HOST
      ? { ...remoteStreams, [room.hostId]: remoteStreams.HOST }
      : remoteStreams;

  return {
    joining,
    room,
    gameView,
    p2pStatus,
    connectedPeersCount,
    errorMessage,
    clearError,
    localStream,
    remoteStreams: mappedRemoteStreams,
    audioEnabled,
    videoEnabled,
    toggleAudio,
    toggleVideo,
    mediaNotice,
    dismissMediaNotice,
    updateSettings,
    addBot,
    setBotDifficulty,
    removeBot,
    startGame,
    sendAction,
    rematch,
    returnToLobby,
    leaveRoom,
  };
}

async function handleRenegotiationSdp(
  pc: any,
  sdp: RTCSessionDescriptionInit,
  sendAnswer: (answerSdp: RTCSessionDescriptionInit) => void
) {
  if (!WebRTCNative) return;
  try {
    await pc.setRemoteDescription(new WebRTCNative.RTCSessionDescription(sdp));
    if (sdp.type === 'offer') {
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendAnswer({ type: answer.type, sdp: answer.sdp });
    }
  } catch {
    // ignore stale SDP race
  }
}
