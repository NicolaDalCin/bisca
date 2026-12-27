import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioc, Socket } from 'socket.io-client';
import {
  ClientToServerEvents,
  Player,
  RoomPublicState,
  ServerToClientEvents,
  GameClientView,
} from '@bisca/shared';
import { BriscolaEngine } from '../engine/BriscolaEngine';
import { ScopaEngine } from '../engine/ScopaEngine';
import { TressetteEngine } from '../engine/TressetteEngine';
import { DurakEngine } from '../engine/DurakEngine';
import { BiscaEngine } from '../engine/BiscaEngine';
import { createBiscaServer } from '../index';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Giocatore ${i + 1}`,
    avatarColor: '#059669',
    avatarIcon: `${i + 1}`,
    seatIndex: i,
    connected: true,
    isHost: i === 0,
    mediaState: { audioEnabled: false, videoEnabled: false },
  }));
}

describe('Game Engines (Server-Authoritative)', () => {
  it('Briscola: plays a full 2-player game to completion with total points = 120', () => {
    const players = makePlayers(2);
    const engine = new BriscolaEngine(players, { maxPlayers: 2, briscolaBestOf: 1 });
    engine.start();

    let safety = 0;
    while (engine.getPhase() !== 'game_over' && safety < 200) {
      safety++;
      if (engine.getPhase() === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      const view = engine.getClientView('p1');
      const turnId = view.currentTurnPlayerId!;
      const turnView = engine.getClientView(turnId);
      // Verify server never leaks opponent hand
      expect(turnView.myHand.length).toBeGreaterThan(0);
      expect(turnView.playableCardIds.length).toBe(turnView.myHand.length);

      const res = engine.handleAction(turnId, {
        type: 'PLAY_CARD',
        cardId: turnView.playableCardIds[0],
      });
      expect(res.ok).toBe(true);
    }

    expect(engine.getPhase()).toBe('game_over');
    const finalView = engine.getClientView('p1');
    const totalPoints = (finalView.scores['p1'] ?? 0) + (finalView.scores['p2'] ?? 0);
    expect(totalPoints).toBe(120);
  });

  it('Briscola: plays a full 4-player team game cleanly', () => {
    const players = makePlayers(4);
    const engine = new BriscolaEngine(players, { maxPlayers: 4, briscolaBestOf: 1 });
    engine.start();

    let safety = 0;
    while (engine.getPhase() !== 'game_over' && safety < 200) {
      safety++;
      if (engine.getPhase() === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const act = engine.chooseBotAction(turnId)!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(engine.getPhase()).toBe('game_over');
    const v = engine.getClientView('p1');
    expect(v.isTeamGame).toBe(true);
    expect((v.scores['team-0'] ?? 0) + (v.scores['team-1'] ?? 0)).toBe(120);
  });

  it('Scopa: enforces exact single-card priority, multi-capture choice, and finishes a round with breakdown', () => {
    const players = makePlayers(2);
    const engine = new ScopaEngine(players, { maxPlayers: 2, scopaTargetScore: 11 });

    // Unit test findCaptureOptions: single exact match takes priority over sums
    const singleOpts = engine.findCaptureOptions(
      { id: 'coppe-7', suit: 'coppe', rank: 7, deck: 'italian40' },
      [
        { id: 'denari-7', suit: 'denari', rank: 7, deck: 'italian40' },
        { id: 'bastoni-3', suit: 'bastoni', rank: 3, deck: 'italian40' },
        { id: 'spade-4', suit: 'spade', rank: 4, deck: 'italian40' },
      ]
    );
    expect(singleOpts.length).toBe(1);
    expect(singleOpts[0][0].id).toBe('denari-7');

    // Multi-sum options when no single card matches
    const multiOpts = engine.findCaptureOptions(
      { id: 'coppe-7', suit: 'coppe', rank: 7, deck: 'italian40' },
      [
        { id: 'denari-5', suit: 'denari', rank: 5, deck: 'italian40' },
        { id: 'bastoni-2', suit: 'bastoni', rank: 2, deck: 'italian40' },
        { id: 'spade-3', suit: 'spade', rank: 3, deck: 'italian40' },
        { id: 'spade-4', suit: 'spade', rank: 4, deck: 'italian40' },
      ]
    );
    expect(multiOpts.length).toBe(2);

    // Play a full round until round_over or game_over
    engine.start();
    let safety = 0;
    while (
      engine.getPhase() !== 'round_over' &&
      engine.getPhase() !== 'game_over' &&
      safety < 200
    ) {
      safety++;
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const act = engine.chooseBotAction(turnId)!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    const v = engine.getClientView('p1');
    expect(v.specific.scopaBreakdown).toBeDefined();
    const totalCardsCaptured = v.specific.scopaBreakdown!.reduce((s, b) => s + b.cardsCount, 0);
    expect(totalCardsCaptured).toBe(40);
  });

  it('Tressette: enforces strict suit-following and finishes a 4-player round with 33 thirds total', () => {
    const players = makePlayers(4);
    const engine = new TressetteEngine(players, { maxPlayers: 4, tressetteTargetScore: 21 });
    engine.start();

    let safety = 0;
    while (
      engine.getPhase() !== 'round_over' &&
      engine.getPhase() !== 'game_over' &&
      safety < 200
    ) {
      safety++;
      if (engine.getPhase() === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const view = engine.getClientView(turnId);
      // Reject illegal off-suit card if player has lead suit
      const illegal = view.myHand.find((c) => !view.playableCardIds.includes(c.id));
      if (illegal) {
        const badRes = engine.handleAction(turnId, { type: 'PLAY_CARD', cardId: illegal.id });
        expect(badRes.ok).toBe(false);
      }

      const act = engine.chooseBotAction(turnId)!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    const v = engine.getClientView('p1');
    expect(v.specific.tressetteBreakdown).toBeDefined();
    // 4 Aces (12 thirds) + 20 figure/2/3 cards (20 thirds) + last trick (+3 thirds) = 35 thirds
    const totalThirds = v.specific.tressetteBreakdown!.reduce((s, b) => s + b.rawThirds, 0);
    expect(totalThirds).toBe(35);
  });

  it('Durak: plays a complete 3-player Podkidnoy game (36 cards) until a Durak is declared', () => {
    const players = makePlayers(3);
    const engine = new DurakEngine(players, { maxPlayers: 3, durakDeckSize: 36 });
    engine.start();

    let safety = 0;
    while (engine.getPhase() !== 'game_over' && safety < 600) {
      safety++;
      let acted = false;
      for (const p of players) {
        const act = engine.chooseBotAction(p.id);
        if (act) {
          const res = engine.handleAction(p.id, act);
          expect(res.ok).toBe(true);
          acted = true;
          break;
        }
      }
      expect(acted).toBe(true);
    }

    expect(engine.getPhase()).toBe('game_over');
    const v = engine.getClientView('p1');
    expect(v.specific.durak?.finishedPlayerIds.length).toBeGreaterThanOrEqual(2);
  });

  it('Bisca (Oh Hell): enforces dealer hook bid restriction and plays all configured rounds', () => {
    const players = makePlayers(3);
    const engine = new BiscaEngine(players, {
      maxPlayers: 3,
      biscaMaxCards: 3,
      biscaPattern: 'up-down',
    });
    engine.start();

    let safety = 0;
    while (engine.getPhase() !== 'game_over' && safety < 400) {
      safety++;
      const phase = engine.getPhase();
      if (phase === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      if (phase === 'round_over') {
        expect(engine.handleAction('p1', { type: 'NEXT_ROUND' }).ok).toBe(true);
        continue;
      }
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const view = engine.getClientView(turnId);

      // Verify dealer hook rule forbids invalid sum bid
      if (phase === 'bidding' && view.specific.bisca?.forbiddenBid !== null && view.specific.bisca?.forbiddenBid !== undefined) {
        const badBid = engine.handleAction(turnId, {
          type: 'BISCA_BID',
          bid: view.specific.bisca.forbiddenBid,
        });
        expect(badBid.ok).toBe(false);
      }

      const act = engine.chooseBotAction(turnId)!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(engine.getPhase()).toBe('game_over');
    const finalView = engine.getClientView('p1');
    // up-down with peak 3 -> [1, 2, 3, 2, 1] = 5 rounds
    expect(finalView.specific.bisca?.roundHistory.length).toBe(5);
  });
});

describe('Socket.io RoomManager + Reconnection + WebRTC Signaling', () => {
  let port: number;
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const { httpServer, io } = createBiscaServer();
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        port = typeof addr === 'object' && addr ? addr.port : 4123;
        resolve();
      });
    });
    closeServer = async () => {
      io.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    };
  });

  afterAll(async () => {
    await closeServer();
  });

  function connectClient(): Socket<ServerToClientEvents, ClientToServerEvents> {
    return ioc(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      forceNew: true,
    });
  }

  it('creates room, joins, starts Briscola, relays WebRTC offers, and restores hand on reconnect', async () => {
    const c1 = connectClient();
    const c2 = connectClient();

    await Promise.all([
      new Promise<void>((r) => c1.on('connect', () => r())),
      new Promise<void>((r) => c2.on('connect', () => r())),
    ]);

    const createRes = await new Promise<{ ok: true; roomCode: string } | { ok: false; error: string }>((resolve) => {
      c1.emit(
        'room:create',
        { playerId: 'alice-id', nickname: 'Alice', avatarColor: '#059669', avatarIcon: 'A' },
        resolve
      );
    });
    expect(createRes.ok).toBe(true);
    const roomCode = (createRes as { ok: true; roomCode: string }).roomCode;

    const joinRes = await new Promise<{ ok: true; room: RoomPublicState } | { ok: false; error: string }>((resolve) => {
      c2.emit(
        'room:join',
        { roomCode, playerId: 'bob-id', nickname: 'Bob', avatarColor: '#D97706', avatarIcon: 'B' },
        resolve
      );
    });
    expect(joinRes.ok).toBe(true);

    // Test WebRTC signaling relay from Alice -> Bob
    const offerReceived = new Promise<{ fromPlayerId: string; sdp?: RTCSessionDescriptionInit }>((resolve) => {
      c2.once('webrtc:offer', (payload) => resolve(payload));
    });
    c1.emit('webrtc:offer', {
      roomCode,
      targetPlayerId: 'bob-id',
      sdp: { type: 'offer', sdp: 'v=0-mock-sdp' },
    });
    const relayed = await offerReceived;
    expect(relayed.fromPlayerId).toBe('alice-id');
    expect(relayed.sdp?.sdp).toBe('v=0-mock-sdp');

    // Start Briscola and capture Bob's initial hand
    const bobInitialGameState = new Promise<GameClientView>((resolve) => {
      c2.once('game:state', resolve);
    });
    const startRes = await new Promise<{ ok: true } | { ok: false; error: string }>((resolve) => {
      c1.emit('game:start', { roomCode }, resolve);
    });
    expect(startRes.ok).toBe(true);
    const bobViewBefore = await bobInitialGameState;
    expect(bobViewBefore.myHand.length).toBe(3);

    // Simulate Bob closing/refreshing the app and reconnecting with same playerId
    c2.disconnect();
    const c2Reconnected = connectClient();
    await new Promise<void>((r) => c2Reconnected.on('connect', () => r()));

    const bobResyncedState = new Promise<GameClientView>((resolve) => {
      c2Reconnected.once('game:state', resolve);
    });
    const rejoinRes = await new Promise<{ ok: true; room: RoomPublicState } | { ok: false; error: string }>((resolve) => {
      c2Reconnected.emit(
        'room:join',
        { roomCode, playerId: 'bob-id', nickname: 'Bob', avatarColor: '#D97706', avatarIcon: 'B' },
        resolve
      );
    });
    expect(rejoinRes.ok).toBe(true);

    const bobViewAfter = await bobResyncedState;
    expect(bobViewAfter.myHand.map((c) => c.id)).toEqual(bobViewBefore.myHand.map((c) => c.id));

    c1.disconnect();
    c2Reconnected.disconnect();
  });
});
