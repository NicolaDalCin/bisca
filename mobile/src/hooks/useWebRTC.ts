import { MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Player, PlayerMediaState } from '@bisca/shared';
import { TypedClientSocket } from './useSocket';

// Safely load react-native-webrtc (active in Expo Dev Client & EAS APK; graceful fallback in Expo Go)
interface NativeWebRTCModule {
  RTCPeerConnection: new (config: RTCConfiguration) => any;
  RTCSessionDescription: new (desc: RTCSessionDescriptionInit) => any;
  RTCIceCandidate: new (cand: RTCIceCandidateInit) => any;
  mediaDevices: {
    getUserMedia: (constraints: { audio: boolean; video: boolean | object }) => Promise<any>;
  };
  RTCView: React.ComponentType<{
    streamURL: string;
    style?: any;
    objectFit?: 'contain' | 'cover';
    mirror?: boolean;
    zOrder?: number;
  }>;
}

let WebRTCNative: NativeWebRTCModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('react-native-webrtc');
  if (mod && mod.RTCPeerConnection && mod.mediaDevices) {
    WebRTCNative = mod;
  }
} catch {
  WebRTCNative = null;
}

export const isNativeWebRTCAvailable = Boolean(WebRTCNative);
export const NativeRTCView = WebRTCNative?.RTCView ?? null;

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ];
  const turnUrl = process.env.EXPO_PUBLIC_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: process.env.EXPO_PUBLIC_TURN_USERNAME || undefined,
      credential: process.env.EXPO_PUBLIC_TURN_PASSWORD || undefined,
    });
  }
  return servers;
}

export function useWebRTC({
  socketRef,
  roomCode,
  myPlayerId,
  players,
  onMediaStateChange,
}: {
  socketRef: MutableRefObject<TypedClientSocket | null>;
  roomCode: string;
  myPlayerId: string;
  players: Player[];
  onMediaStateChange: (state: PlayerMediaState) => void;
}) {
  const [localStream, setLocalStream] = useState<any | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, any>>({});
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [webrtcNotice, setWebrtcNotice] = useState<string | null>(null);

  const peersRef = useRef<Map<string, any>>(new Map());
  const localStreamRef = useRef<any | null>(null);

  const cleanupPeer = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      peersRef.current.delete(peerId);
    }
    setRemoteStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const ensurePeerConnection = useCallback(
    (peerId: string) => {
      if (!WebRTCNative) return null;
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new WebRTCNative.RTCPeerConnection({
        iceServers: buildIceServers(),
      });

      pc.onicecandidate = (event: any) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('webrtc:ice-candidate', {
            roomCode,
            targetPlayerId: peerId,
            candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate,
          });
        }
      };

      pc.ontrack = (event: any) => {
        const stream = event.streams?.[0];
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
        }
      };

      pc.onaddstream = (event: any) => {
        if (event.stream) {
          setRemoteStreams((prev) => ({ ...prev, [peerId]: event.stream }));
        }
      };

      if (localStreamRef.current) {
        const tracks = localStreamRef.current.getTracks?.() ?? [];
        tracks.forEach((track: any) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [roomCode, socketRef]
  );

  const renegotiateWithPeers = useCallback(async () => {
    if (!WebRTCNative || !socketRef.current) return;
    const remoteHumans = players.filter((p) => !p.isBot && p.connected && p.id !== myPlayerId);
    for (const remote of remoteHumans) {
      const pc = ensurePeerConnection(remote.id);
      if (!pc) continue;
      try {
        const offer = await pc.createOffer({});
        await pc.setLocalDescription(offer);
        socketRef.current.emit('webrtc:offer', {
          roomCode,
          targetPlayerId: remote.id,
          sdp: { type: offer.type, sdp: offer.sdp },
        });
      } catch {
        // Ignore transient negotiation race
      }
    }
  }, [ensurePeerConnection, myPlayerId, players, roomCode, socketRef]);

  const ensureLocalMedia = useCallback(
    async (wantAudio: boolean, wantVideo: boolean) => {
      if (!WebRTCNative) {
        setWebrtcNotice(
          'Video/Audio WebRTC nativo attivo in Expo Dev Client o APK (in Expo Go usa la modalità solo tavolo).'
        );
        return false;
      }

      try {
        if (!localStreamRef.current) {
          const stream = await WebRTCNative.mediaDevices.getUserMedia({
            audio: true,
            video: {
              facingMode: 'user',
              width: { ideal: 360 },
              height: { ideal: 360 },
              frameRate: { ideal: 20 },
            },
          });
          localStreamRef.current = stream;
          setLocalStream(stream);

          // Attach tracks to any existing peer connections
          for (const pc of peersRef.current.values()) {
            stream.getTracks().forEach((track: any) => {
              try {
                pc.addTrack(track, stream);
              } catch {
                // Track already added
              }
            });
          }
        }

        const stream = localStreamRef.current;
        stream.getAudioTracks().forEach((t: any) => {
          t.enabled = wantAudio;
        });
        stream.getVideoTracks().forEach((t: any) => {
          t.enabled = wantVideo;
        });

        setAudioEnabled(wantAudio);
        setVideoEnabled(wantVideo);
        setWebrtcNotice(null);
        onMediaStateChange({ audioEnabled: wantAudio, videoEnabled: wantVideo });
        await renegotiateWithPeers();
        return true;
      } catch {
        setWebrtcNotice('Permesso fotocamera o microfono negato sul dispositivo.');
        return false;
      }
    },
    [onMediaStateChange, renegotiateWithPeers]
  );

  const toggleAudio = useCallback(() => {
    ensureLocalMedia(!audioEnabled, videoEnabled);
  }, [audioEnabled, videoEnabled, ensureLocalMedia]);

  const toggleVideo = useCallback(() => {
    ensureLocalMedia(audioEnabled, !videoEnabled);
  }, [audioEnabled, videoEnabled, ensureLocalMedia]);

  // Listen for WebRTC signaling events on Socket.io
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !WebRTCNative) return;

    const handleOffer = async (payload: {
      fromPlayerId: string;
      sdp?: RTCSessionDescriptionInit;
    }) => {
      if (!payload.sdp || !WebRTCNative) return;
      const pc = ensurePeerConnection(payload.fromPlayerId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new WebRTCNative.RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', {
          roomCode,
          targetPlayerId: payload.fromPlayerId,
          sdp: { type: answer.type, sdp: answer.sdp },
        });
      } catch {
        // Ignore stale offer
      }
    };

    const handleAnswer = async (payload: {
      fromPlayerId: string;
      sdp?: RTCSessionDescriptionInit;
    }) => {
      if (!payload.sdp || !WebRTCNative) return;
      const pc = peersRef.current.get(payload.fromPlayerId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new WebRTCNative.RTCSessionDescription(payload.sdp));
      } catch {
        // Ignore stale answer
      }
    };

    const handleCandidate = async (payload: {
      fromPlayerId: string;
      candidate?: RTCIceCandidateInit;
    }) => {
      if (!payload.candidate || !WebRTCNative) return;
      const pc = ensurePeerConnection(payload.fromPlayerId);
      if (!pc) return;
      try {
        await pc.addIceCandidate(new WebRTCNative.RTCIceCandidate(payload.candidate));
      } catch {
        // Ignore late ICE candidate
      }
    };

    const handlePeerLeft = ({ playerId }: { playerId: string }) => {
      cleanupPeer(playerId);
    };

    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleCandidate);
    socket.on('webrtc:peer-left', handlePeerLeft);

    return () => {
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleCandidate);
      socket.off('webrtc:peer-left', handlePeerLeft);
    };
  }, [cleanupPeer, ensurePeerConnection, roomCode, socketRef]);

  // Initiate offers deterministically (lexicographically lower ID initiates) when peers join
  useEffect(() => {
    if (!WebRTCNative || !socketRef.current) return;
    const remoteHumans = players.filter((p) => !p.isBot && p.connected && p.id !== myPlayerId);
    remoteHumans.forEach(async (peer) => {
      if (myPlayerId < peer.id && !peersRef.current.has(peer.id)) {
        const pc = ensurePeerConnection(peer.id);
        if (!pc) return;
        try {
          const offer = await pc.createOffer({});
          await pc.setLocalDescription(offer);
          socketRef.current?.emit('webrtc:offer', {
            roomCode,
            targetPlayerId: peer.id,
            sdp: { type: offer.type, sdp: offer.sdp },
          });
        } catch {
          // ignore
        }
      }
    });
  }, [ensurePeerConnection, myPlayerId, players, roomCode, socketRef]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      peersRef.current.forEach((pc) => {
        try {
          pc.close();
        } catch {
          // ignore
        }
      });
      peersRef.current.clear();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks?.().forEach((t: any) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, []);

  return {
    localStream,
    remoteStreams,
    audioEnabled,
    videoEnabled,
    toggleAudio,
    toggleVideo,
    webrtcNotice,
    dismissNotice: () => setWebrtcNotice(null),
  };
}
