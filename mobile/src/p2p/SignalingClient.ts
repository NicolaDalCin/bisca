import { P2PSignalingEnvelope } from '@bisca/shared';

export type SignalingStatus = 'connecting' | 'online' | 'offline';

const SIGNALING_BASE = 'https://ntfy.sh';

/**
 * Lightweight zero-backend signaling relay using public ntfy.sh rooms.
 * Only used for the initial WebRTC OFFER/ANSWER handshake (2 messages per peer).
 * Once connected, all game state and media renegotiation travel P2P over WebRTC DataChannel.
 */
export class SignalingClient {
  private topic: string;
  private localPeerId: string;
  private ws: WebSocket | null = null;
  private closed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private seenIds: Set<string> = new Set();
  private onMessage: (env: P2PSignalingEnvelope) => void;
  private onStatus: (status: SignalingStatus) => void;

  constructor(
    roomCode: string,
    localPeerId: string,
    onMessage: (env: P2PSignalingEnvelope) => void,
    onStatus: (status: SignalingStatus) => void
  ) {
    this.topic = `bisca-online-sig-v1-${roomCode.trim().toUpperCase()}`;
    this.localPeerId = localPeerId;
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  public connect(): void {
    this.closed = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closed) return;
    this.onStatus('connecting');

    try {
      const ws = new WebSocket(`wss://ntfy.sh/${this.topic}/ws`);
      this.ws = ws;

      ws.onopen = () => {
        if (this.closed) {
          ws.close();
          return;
        }
        this.onStatus('online');
      };

      ws.onmessage = (event) => {
        try {
          const raw = typeof event.data === 'string' ? event.data : '';
          if (!raw) return;
          const wrapper = JSON.parse(raw);
          if (wrapper.event === 'open') {
            this.onStatus('online');
            return;
          }
          if (wrapper.event !== 'message' || typeof wrapper.message !== 'string') {
            return;
          }
          if (wrapper.id && this.seenIds.has(wrapper.id)) return;
          if (wrapper.id) this.seenIds.add(wrapper.id);

          const env = JSON.parse(wrapper.message) as P2PSignalingEnvelope;
          if (!env || env.v !== 1) return;
          if (env.fromPeerId === this.localPeerId) return;
          if (env.toPeerId !== this.localPeerId && env.toPeerId !== 'HOST') return;
          // Ignore stale messages older than 60s
          if (typeof env.ts === 'number' && Math.abs(Date.now() - env.ts) > 60000) {
            return;
          }
          this.onMessage(env);
        } catch {
          // Ignore malformed relay frames
        }
      };

      ws.onerror = () => {
        if (!this.closed) {
          this.onStatus('offline');
        }
      };

      ws.onclose = () => {
        if (this.closed) return;
        this.onStatus('offline');
        this.scheduleReconnect();
      };
    } catch {
      this.onStatus('offline');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, 3500);
  }

  public async send(envelope: Omit<P2PSignalingEnvelope, 'v' | 'ts'>): Promise<boolean> {
    if (this.closed) return false;
    const full: P2PSignalingEnvelope = {
      ...envelope,
      v: 1,
      ts: Date.now(),
    };
    try {
      const res = await fetch(`${SIGNALING_BASE}/${this.topic}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(full),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public close(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
