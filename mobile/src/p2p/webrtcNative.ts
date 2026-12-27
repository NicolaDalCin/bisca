import React from 'react';

export interface NativeWebRTCModule {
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

let cachedModule: NativeWebRTCModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('react-native-webrtc');
  if (mod && mod.RTCPeerConnection && mod.RTCSessionDescription) {
    cachedModule = mod;
  }
} catch {
  cachedModule = null;
}

export const WebRTCNative = cachedModule;
export const isNativeWebRTCAvailable = Boolean(cachedModule);
export const NativeRTCView = cachedModule?.RTCView ?? null;

export function buildIceServers(): RTCIceServer[] {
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

/**
 * Waits briefly for ICE gathering to finish so OFFER/ANSWER SDPs carry all candidates
 * in a single signaling round-trip (non-trickle / vanilla ICE).
 */
export function waitForIceGatheringComplete(pc: any, timeoutMs = 1900): Promise<void> {
  if (!pc || pc.iceGatheringState === 'complete') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    const prev = pc.onicegatheringstatechange;
    pc.onicegatheringstatechange = (ev: any) => {
      if (typeof prev === 'function') prev(ev);
      if (pc.iceGatheringState === 'complete') {
        done();
      }
    };
  });
}
