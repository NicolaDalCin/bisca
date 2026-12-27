import { describe, expect, it } from 'vitest';
import {
  BiscaEngine,
  BotDifficulty,
  Briscola5Engine,
  BriscolaEngine,
  chooseBotActionAsync,
  chooseBotActionSync,
  determineBiscaTrickWinner,
  DurakEngine,
  getRemainingUnknownCards,
  Player,
  sampleDeterminization,
  ScopaEngine,
  TressetteEngine,
  validatePlayerCountForGame,
} from '@bisca/shared';
import {
  parseVoiceAuctionTranscript,
  validateVoiceAuctionCommand,
} from '../../../mobile/src/lib/voiceBidParser';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Bot ${i + 1}`,
    avatarColor: '#0F766E',
    avatarIcon: '♠',
    seatIndex: i,
    connected: true,
    isHost: i === 0,
    isBot: true,
    mediaState: { audioEnabled: false, videoEnabled: false },
  }));
}

describe('Bisca Trevigiana — Suit Hierarchy, Live Asso di Denari, Blind 1-Card Round & 3 Lives', () => {
  it('enforces fixed suit hierarchy Denari > Spade > Coppe > Bastoni', () => {
    // Even a 2 of Denari beats an Ace of Spade!
    const w1 = determineBiscaTrickWinner([
      { playerId: 'p1', card: { id: 'spade-1', suit: 'spade', rank: 1, deck: 'italian40' } },
      { playerId: 'p2', card: { id: 'denari-2', suit: 'denari', rank: 2, deck: 'italian40' } },
      { playerId: 'p3', card: { id: 'coppe-1', suit: 'coppe', rank: 1, deck: 'italian40' } },
    ]);
    expect(w1).toBe('p2');

    // Spade beats Coppe, Coppe beats Bastoni
    const w2 = determineBiscaTrickWinner([
      { playerId: 'p1', card: { id: 'bastoni-1', suit: 'bastoni', rank: 1, deck: 'italian40' } },
      { playerId: 'p2', card: { id: 'coppe-2', suit: 'coppe', rank: 2, deck: 'italian40' } },
      { playerId: 'p3', card: { id: 'spade-2', suit: 'spade', rank: 2, deck: 'italian40' } },
    ]);
    expect(w2).toBe('p3');
  });

  it('Asso di Denari takes on-the-spot choice: "highest" beats all, "lowest" loses to all', () => {
    const winnerHigh = determineBiscaTrickWinner(
      [
        { playerId: 'p1', card: { id: 'denari-3', suit: 'denari', rank: 3, deck: 'italian40' } },
        { playerId: 'p2', card: { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' } },
        { playerId: 'p3', card: { id: 'spade-1', suit: 'spade', rank: 1, deck: 'italian40' } },
      ],
      'highest'
    );
    expect(winnerHigh).toBe('p2');

    // Asso di Denari set to "lowest" loses even to 2 of Bastoni!
    const winnerLow = determineBiscaTrickWinner(
      [
        { playerId: 'p1', card: { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' } },
        { playerId: 'p2', card: { id: 'bastoni-2', suit: 'bastoni', rank: 2, deck: 'italian40' } },
      ],
      'lowest'
    );
    expect(winnerLow).toBe('p2');
  });

  it('1-card blind round hides own card, exposes opponents cards, enforces hook rule, and handles blind Asso di Denari choice', () => {
    const players = makePlayers(3);
    const engine = new BiscaEngine(players, {
      maxPlayers: 3,
      biscaMaxCards: 3,
      biscaPattern: 'up-down',
    });
    engine.start();

    // Round 1 is a 1-card blind round!
    const v1 = engine.getClientView('p1');
    expect(v1.specific.bisca?.cardsThisRound).toBe(1);
    expect(v1.specific.bisca?.isBlindRound).toBe(true);
    expect(v1.myHand.length).toBe(1); // rendered face-down in UI so player can tap to flip/play
    expect(engine.getObservation('p1').myHand.length).toBe(0); // bots never peek at own blind card
    expect(v1.handCounts['p1']).toBe(1);
    expect(Object.keys(v1.specific.bisca?.blindVisibleOpponentCards ?? {}).sort()).toEqual([
      'p2',
      'p3',
    ]);
    // Everyone starts with 3 lives
    expect(v1.specific.bisca?.lives).toEqual({ p1: 3, p2: 3, p3: 3 });

    // Bidding order in Round 1: p1 -> p2 -> p3 (dealer)
    const dealerId = v1.specific.bisca!.dealerId;
    const firstId = v1.currentTurnPlayerId!;
    const secondId = ['p1', 'p2', 'p3'].find((id) => id !== firstId && id !== dealerId)!;

    // Rig round 1 hands so firstId has Asso di Denari (to test blind choosing_asso!)
    const rigged = engine.cloneWithDeterminization(firstId, {
      hands: {
        [firstId]: [{ id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' }],
        [secondId]: [{ id: 'bastoni-2', suit: 'bastoni', rank: 2, deck: 'italian40' }],
        [dealerId]: [{ id: 'spade-1', suit: 'spade', rank: 1, deck: 'italian40' }],
      },
      deck: [],
    }) as BiscaEngine;

    expect(rigged.handleAction(firstId, { type: 'BISCA_BID', bid: 0 }).ok).toBe(true);
    expect(rigged.handleAction(secondId, { type: 'BISCA_BID', bid: 0 }).ok).toBe(true);

    // Hook rule: dealer CANNOT bid 1 because 0 + 0 + 1 = 1 === cardsThisRound!
    const vDealer = rigged.getClientView(dealerId);
    expect(vDealer.specific.bisca?.forbiddenBid).toBe(1);
    expect(rigged.handleAction(dealerId, { type: 'BISCA_BID', bid: 1 }).ok).toBe(false);
    expect(rigged.handleAction(dealerId, { type: 'BISCA_BID', bid: 0 }).ok).toBe(true);

    // Now firstId flips their blind card -> it's Asso di Denari -> enters choosing_asso phase!
    expect(rigged.handleAction(firstId, { type: 'PLAY_CARD', cardId: 'denari-1' }).ok).toBe(true);
    expect(rigged.getPhase()).toBe('choosing_asso');
    expect(rigged.getClientView(firstId).specific.bisca?.pendingAssoChoicePlayerId).toBe(firstId);

    // firstId bid 0, so firstId chooses 'lowest' to avoid winning!
    expect(rigged.handleAction(firstId, { type: 'BISCA_CHOOSE_ASSO', value: 'lowest' }).ok).toBe(true);
    expect(rigged.getPhase()).toBe('playing');

    expect(rigged.handleAction(secondId, { type: 'PLAY_CARD', cardId: 'bastoni-2' }).ok).toBe(true);
    expect(rigged.handleAction(dealerId, { type: 'PLAY_CARD', cardId: 'spade-1' }).ok).toBe(true);
    expect(rigged.getPhase()).toBe('trick_resolve');
    rigged.resolvePendingTransition();

    // dealerId won the trick with spade-1 (since denari-1 was set to 'lowest'), so dealerId loses 1 life!
    const after = rigged.getClientView('p1');
    expect(after.specific.bisca?.lives[dealerId]).toBe(2);
    expect(after.specific.bisca?.lives[firstId]).toBe(3);
    expect(after.specific.bisca?.lives[secondId]).toBe(3);
  });

  it('Medium & Expert Bisca bots choose assoValue="highest" to win and assoValue="lowest" to lose', () => {
    const players = makePlayers(2);
    const base = new BiscaEngine(players, {
      maxPlayers: 2,
      biscaMaxCards: 3,
      biscaPattern: 'up-only',
    });
    base.start();

    // Advance past round 1 (1-card blind) to round 2 (2 cards visible)
    let safety = 0;
    while (base.getPhase() !== 'round_over' && safety++ < 25) {
      if (base.getPhase() === 'trick_resolve') {
        base.resolvePendingTransition();
      } else {
        const tid = base.getClientView('p1').currentTurnPlayerId!;
        base.handleAction(tid, base.chooseMediumAction(tid)!);
      }
    }
    base.handleAction('p1', { type: 'NEXT_ROUND' });

    const leader = base.getClientView('p1').currentTurnPlayerId!;
    const follower = leader === 'p1' ? 'p2' : 'p1';

    // Case 1: follower holds denari-1 + bastoni-2, needs to WIN (bid 2) -> must play denari-1 as 'highest'
    const detWin = base.cloneWithDeterminization(follower, {
      hands: {
        [leader]: [
          { id: 'denari-10', suit: 'denari', rank: 10, deck: 'italian40' },
          { id: 'bastoni-4', suit: 'bastoni', rank: 4, deck: 'italian40' },
        ],
        [follower]: [
          { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' },
          { id: 'spade-1', suit: 'spade', rank: 1, deck: 'italian40' },
        ],
      },
      deck: [],
    }) as BiscaEngine;

    expect(detWin.handleAction(leader, { type: 'BISCA_BID', bid: 1 }).ok).toBe(true);
    expect(detWin.handleAction(follower, { type: 'BISCA_BID', bid: 2 }).ok).toBe(true);
    expect(detWin.handleAction(leader, { type: 'PLAY_CARD', cardId: 'denari-10' }).ok).toBe(true);

    const medWin = detWin.chooseMediumAction(follower);
    const expWin = chooseBotActionSync(detWin, follower, 'expert', {
      iterations: 40,
      timeBudgetMs: 200,
    });
    expect(medWin).toEqual({ type: 'PLAY_CARD', cardId: 'denari-1', assoValue: 'highest' });
    expect(expWin).toEqual({ type: 'PLAY_CARD', cardId: 'denari-1', assoValue: 'highest' });

    // Case 2: follower holds denari-1 + denari-3, needs to LOSE (bid 0) vs bastoni-4 -> must play denari-1 as 'lowest'
    const detLose = base.cloneWithDeterminization(follower, {
      hands: {
        [leader]: [
          { id: 'bastoni-4', suit: 'bastoni', rank: 4, deck: 'italian40' },
          { id: 'bastoni-5', suit: 'bastoni', rank: 5, deck: 'italian40' },
        ],
        [follower]: [
          { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' },
          { id: 'denari-3', suit: 'denari', rank: 3, deck: 'italian40' },
        ],
      },
      deck: [],
    }) as BiscaEngine;

    expect(detLose.handleAction(leader, { type: 'BISCA_BID', bid: 1 }).ok).toBe(true);
    expect(detLose.handleAction(follower, { type: 'BISCA_BID', bid: 0 }).ok).toBe(true);
    expect(detLose.handleAction(leader, { type: 'PLAY_CARD', cardId: 'bastoni-4' }).ok).toBe(true);

    const medLose = detLose.chooseMediumAction(follower);
    const expLose = chooseBotActionSync(detLose, follower, 'expert', {
      iterations: 40,
      timeBudgetMs: 200,
    });
    expect(medLose).toEqual({ type: 'PLAY_CARD', cardId: 'denari-1', assoValue: 'lowest' });
    expect(expLose).toEqual({ type: 'PLAY_CARD', cardId: 'denari-1', assoValue: 'lowest' });
  });
});

describe('CardTracker & Determinization', () => {
  it('excludes seen cards, respects deduced void suits, keeps bottom trump, and has zero duplicates', () => {
    const players = makePlayers(2);
    const engine = new BriscolaEngine(players, { maxPlayers: 2, briscolaBestOf: 1 });
    engine.start();

    const obs = engine.getObservation('p1');
    const unknown = getRemainingUnknownCards(obs);
    // 40 total - 3 myHand - 1 bottomTrump = 36 unknown (3 opp hand + 33 hidden deck)
    expect(unknown.length).toBe(36);

    const det = sampleDeterminization(obs);
    expect(det.hands['p1'].length).toBe(obs.handCounts['p1']);
    expect(det.hands['p2'].length).toBe(obs.handCounts['p2']);
    expect(det.deck.length).toBe(obs.deckCount);
    expect(det.deck[det.deck.length - 1].id).toBe(obs.bottomTrumpCard!.id);

    const allIds = [
      ...det.hands['p1'].map((c) => c.id),
      ...det.hands['p2'].map((c) => c.id),
      ...det.deck.map((c) => c.id),
    ];
    expect(new Set(allIds).size).toBe(40);
  });

  it('deduces void suits in Tressette when opponent cannot follow lead suit', () => {
    const players = makePlayers(2);
    const engine = new TressetteEngine(players, { maxPlayers: 2, tressetteTargetScore: 21 });
    engine.start();

    const leader = engine.getClientView('p1').currentTurnPlayerId!;
    const responder = leader === 'p1' ? 'p2' : 'p1';

    const rigged = engine.cloneWithDeterminization(leader, {
      hands: {
        [leader]: [{ id: 'coppe-3', suit: 'coppe', rank: 3, deck: 'italian40' }],
        [responder]: [{ id: 'spade-4', suit: 'spade', rank: 4, deck: 'italian40' }],
      },
      deck: [],
    });

    expect(rigged.handleAction(leader, { type: 'PLAY_CARD', cardId: 'coppe-3' }).ok).toBe(true);
    expect(rigged.handleAction(responder, { type: 'PLAY_CARD', cardId: 'spade-4' }).ok).toBe(true);

    const obs = rigged.getObservation(leader);
    expect(obs.voidSuits[responder]).toContain('coppe');
  });
});

describe('3-Tier Bot AI (easy / medium / expert ISMCTS) across all 5 games', () => {
  const diffs: BotDifficulty[] = ['easy', 'medium', 'expert'];

  it('Briscola: completes full match with mixed easy & expert bots', () => {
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
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const diff = turnId === 'p1' ? 'expert' : 'easy';
      const act = chooseBotActionSync(engine, turnId, diff, {
        iterations: 28,
        timeBudgetMs: 120,
      })!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }
    expect(engine.getPhase()).toBe('game_over');
  });

  it('Scopa: completes a full round with mixed easy/medium/expert bots', () => {
    const players = makePlayers(2);
    const engine = new ScopaEngine(players, { maxPlayers: 2, scopaTargetScore: 11 });
    engine.start();

    let safety = 0;
    while (
      engine.getPhase() !== 'round_over' &&
      engine.getPhase() !== 'game_over' &&
      safety < 200
    ) {
      safety++;
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const diff = turnId === 'p1' ? 'expert' : 'easy';
      const act = chooseBotActionSync(engine, turnId, diff, {
        iterations: 24,
        timeBudgetMs: 100,
      })!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }
    expect(['round_over', 'game_over']).toContain(engine.getPhase());
  });

  it('Tressette: completes a 4-player round with easy, medium, and expert bots', () => {
    const players = makePlayers(4);
    const engine = new TressetteEngine(players, { maxPlayers: 4, tressetteTargetScore: 21 });
    engine.start();

    let safety = 0;
    while (
      engine.getPhase() !== 'round_over' &&
      engine.getPhase() !== 'game_over' &&
      safety < 250
    ) {
      safety++;
      if (engine.getPhase() === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const diff = diffs[Number(turnId.slice(1)) % 3];
      const act = chooseBotActionSync(engine, turnId, diff, {
        iterations: 20,
        timeBudgetMs: 80,
      })!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }
    expect(['round_over', 'game_over']).toContain(engine.getPhase());
  });

  it('Durak: uses 40-card Carte Trevisane deck and completes a full 3-player game with mixed bots', () => {
    const players = makePlayers(3);
    const engine = new DurakEngine(players, { maxPlayers: 3 });
    engine.start();

    const v0 = engine.getClientView('p1');
    expect(v0.trumpCard?.deck).toBe('italian40');
    expect(v0.myHand.every((c) => c.deck === 'italian40')).toBe(true);
    // 40 cards total - 3*6 dealt = 22 left in deck
    expect(v0.deckCount).toBe(22);

    let safety = 0;
    while (engine.getPhase() !== 'game_over' && safety < 500) {
      safety++;
      let acted = false;
      for (const p of players) {
        if (engine.getLegalActions(p.id).length > 0) {
          const diff = diffs[p.seatIndex % 3];
          const act = chooseBotActionSync(engine, p.id, diff, {
            iterations: 16,
            timeBudgetMs: 60,
          })!;
          expect(engine.handleAction(p.id, act).ok).toBe(true);
          acted = true;
          break;
        }
      }
      expect(acted).toBe(true);
    }
    expect(engine.getPhase()).toBe('game_over');
  });

  it('Bisca: completes a full 3-lives elimination game with easy/medium/expert + async runner', async () => {
    const players = makePlayers(3);
    const engine = new BiscaEngine(players, {
      maxPlayers: 3,
      biscaMaxCards: 3,
      biscaPattern: 'up-down',
    });
    engine.start();

    // Verify async expert bot stays fast within budget
    const t0 = Date.now();
    const firstTurn = engine.getClientView('p1').currentTurnPlayerId!;
    const asyncAct = await chooseBotActionAsync(engine, firstTurn, 'expert', {
      iterations: 36,
      timeBudgetMs: 300,
      minDelayMs: 0,
      maxDelayMs: 0,
    });
    expect(Date.now() - t0).toBeLessThan(900);
    expect(asyncAct).not.toBeNull();
    expect(engine.handleAction(firstTurn, asyncAct!).ok).toBe(true);

    let safety = 0;
    while (engine.getPhase() !== 'game_over' && safety < 600) {
      safety++;
      const phase = engine.getPhase();
      if (phase === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      if (phase === 'round_over') {
        engine.handleAction('p1', { type: 'NEXT_ROUND' });
        continue;
      }
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const diff = diffs[Number(turnId.slice(1)) % 3];
      const act = chooseBotActionSync(engine, turnId, diff, {
        iterations: 16,
        timeBudgetMs: 50,
      })!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(engine.getPhase()).toBe('game_over');
    const v = engine.getClientView('p1');
    const lives = v.specific.bisca?.lives ?? {};
    const survivors = Object.values(lives).filter((l) => l > 0);
    expect(survivors.length).toBeLessThanOrEqual(1);
    expect(v.winnerIds && v.winnerIds.length).toBeGreaterThan(0);
  });
});

describe('Authentic Italian Rules: 3p Briscola, 3p Tressette, 4p Scopone, Scopa Asso Piglia Tutto, Briscola a 5 & Voice Auction', () => {
  it('Scopa Asso Piglia Tutto: Ace sweeps entire non-empty table without free Scopa on mixed cards', () => {
    const players = makePlayers(2);
    const engine = new ScopaEngine(players, { maxPlayers: 2, scopaTargetScore: 11 });
    engine.start();

    // Verify findCaptureOptions sweeps all table cards on Ace
    const table = [
      { id: 'coppe-7', suit: 'coppe' as const, rank: 7, deck: 'italian40' as const },
      { id: 'denari-10', suit: 'denari' as const, rank: 10, deck: 'italian40' as const },
      { id: 'bastoni-4', suit: 'bastoni' as const, rank: 4, deck: 'italian40' as const },
    ];
    const opts = engine.findCaptureOptions(
      { id: 'spade-1', suit: 'spade', rank: 1, deck: 'italian40' },
      table
    );
    expect(opts.length).toBe(1);
    expect(opts[0].map((c) => c.id)).toEqual(['coppe-7', 'denari-10', 'bastoni-4']);

    // Playing Ace on empty table drops it (no capture)
    expect(
      engine.findCaptureOptions({ id: 'spade-1', suit: 'spade', rank: 1, deck: 'italian40' }, [])
    ).toEqual([]);
  });

  it('Briscola in 3: removes a random 2 (39 cards) and completes a full match with bots', () => {
    expect(validatePlayerCountForGame('briscola', 3)).toBeNull();
    const players = makePlayers(3);
    const engine = new BriscolaEngine(players, { maxPlayers: 3, briscolaBestOf: 1 });
    engine.start();

    const v0 = engine.getClientView('p1');
    expect(v0.specific.removedCard).toBeDefined();
    expect(v0.specific.removedCard?.rank).toBe(2);
    // 3 players * 3 cards + 30 deck = 39 cards total
    expect(v0.deckCount).toBe(30);
    expect(v0.myHand.length).toBe(3);

    const diffs: BotDifficulty[] = ['easy', 'medium', 'expert'];
    let safety = 0;
    while (engine.getPhase() !== 'game_over' && safety < 250) {
      safety++;
      if (engine.getPhase() === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const diff = diffs[Number(turnId.slice(1)) % 3];
      const act = chooseBotActionSync(engine, turnId, diff, {
        iterations: 20,
        timeBudgetMs: 60,
      })!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(engine.getPhase()).toBe('game_over');
    const fin = engine.getClientView('p1');
    const totalPts = Object.values(fin.scores).reduce((s, n) => s + n, 0);
    expect(totalPts).toBe(120);
  });

  it('Tressette in 3: removes a random 2, deals 13 cards each (0 deck), and completes a round', () => {
    expect(validatePlayerCountForGame('tressette', 3)).toBeNull();
    const players = makePlayers(3);
    const engine = new TressetteEngine(players, { maxPlayers: 3, tressetteTargetScore: 21 });
    engine.start();

    const v0 = engine.getClientView('p1');
    expect(v0.specific.removedCard?.rank).toBe(2);
    expect(v0.deckCount).toBe(0);
    expect(v0.myHand.length).toBe(13);
    expect(v0.handCounts.p2).toBe(13);
    expect(v0.handCounts.p3).toBe(13);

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
      const act = chooseBotActionSync(engine, turnId, 'medium')!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(['round_over', 'game_over']).toContain(engine.getPhase());
  });

  it('Scopa in 4 (Scopone): deals all 40 cards immediately (10 each, 0 on table, 0 deck) and finishes a round', () => {
    expect(validatePlayerCountForGame('scopa', 4)).toBeNull();
    const players = makePlayers(4);
    players.forEach((p, idx) => (p.team = (idx % 2) as 0 | 1));
    const engine = new ScopaEngine(players, { maxPlayers: 4, scopaTargetScore: 11 });
    engine.start();

    const v0 = engine.getClientView('p1');
    expect(v0.deckCount).toBe(0);
    expect(v0.specific.scopaTableCards?.length).toBe(0);
    expect(v0.myHand.length).toBe(10);
    expect(v0.handCounts.p2).toBe(10);
    expect(v0.handCounts.p3).toBe(10);
    expect(v0.handCounts.p4).toBe(10);

    let safety = 0;
    while (
      engine.getPhase() !== 'round_over' &&
      engine.getPhase() !== 'game_over' &&
      safety < 200
    ) {
      safety++;
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const act = chooseBotActionSync(engine, turnId, 'medium')!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(['round_over', 'game_over']).toContain(engine.getPhase());
  });

  it('Briscola a 5: plays Trick 1 WITHOUT Briscola, declares Briscola AFTER Trick 1, keeps partner secret, and scores round', () => {
    expect(validatePlayerCountForGame('briscola5', 5)).toBeNull();
    expect(validatePlayerCountForGame('briscola5', 4)).not.toBeNull();

    const players = makePlayers(5);
    const engine = new Briscola5Engine(players, { maxPlayers: 5 });
    engine.start();

    const v0 = engine.getClientView('p1');
    expect(v0.phase).toBe('bidding');
    expect(v0.deckCount).toBe(0);
    expect(v0.myHand.length).toBe(8);
    expect(Object.values(v0.handCounts)).toEqual([8, 8, 8, 8, 8]);

    // Reject bid below 61
    expect(engine.handleAction('p1', { type: 'BRISCOLA5_BID', bid: 55 }).ok).toBe(false);
    // Valid opening bid 65
    expect(engine.handleAction('p1', { type: 'BRISCOLA5_BID', bid: 65 }).ok).toBe(true);
    // Reject equal/lower bid 65
    expect(engine.handleAction('p2', { type: 'BRISCOLA5_BID', bid: 65 }).ok).toBe(false);
    // Remaining 4 players pass -> p1 wins auction at 65
    expect(engine.handleAction('p2', { type: 'BRISCOLA5_PASS' }).ok).toBe(true);
    expect(engine.handleAction('p3', { type: 'BRISCOLA5_PASS' }).ok).toBe(true);
    expect(engine.handleAction('p4', { type: 'BRISCOLA5_PASS' }).ok).toBe(true);
    expect(engine.handleAction('p5', { type: 'BRISCOLA5_PASS' }).ok).toBe(true);

    expect(engine.getPhase()).toBe('calling_card');
    // Pick a card NOT in p1's hand so partner is another player
    const p1Ids = new Set(engine.getClientView('p1').myHand.map((c) => c.id));
    const missingRank = [1, 3, 10, 9, 8, 7, 6, 5, 4, 2].find((r) => !p1Ids.has(`coppe-${r}`))!;
    expect(
      engine.handleAction('p1', { type: 'BRISCOLA5_CALL', suit: 'coppe', rank: missingRank }).ok
    ).toBe(true);

    expect(engine.getPhase()).toBe('playing');
    // Trick 1 plays WITHOUT Briscola!
    expect(engine.getClientView('p1').trumpSuit).toBeNull();
    expect(engine.getClientView('p1').specific.briscola5?.trickNumber).toBe(1);
    // Caller must NOT see secret partner before card is played
    expect(engine.getClientView('p1').specific.briscola5?.partnerId).toBeNull();

    // Play the 5 cards of Trick 1
    for (let i = 0; i < 5; i++) {
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const act = chooseBotActionSync(engine, turnId, 'medium')!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }
    expect(engine.getPhase()).toBe('trick_resolve');
    engine.resolvePendingTransition();

    // Right after Trick 1, phase MUST be 'choosing_trump' for caller p1!
    expect(engine.getPhase()).toBe('choosing_trump');
    expect(engine.getClientView('p1').currentTurnPlayerId).toBe('p1');
    expect(engine.handleAction('p1', { type: 'BRISCOLA5_CHOOSE_TRUMP', suit: 'coppe' }).ok).toBe(true);
    expect(engine.getPhase()).toBe('playing');
    expect(engine.getClientView('p1').trumpSuit).toBe('coppe');

    // Play out remaining 7 tricks with mixed bots (including expert ISMCTS)
    const diffs: BotDifficulty[] = ['easy', 'medium', 'expert'];
    let safety = 0;
    while (engine.getPhase() !== 'round_over' && safety < 150) {
      safety++;
      if (engine.getPhase() === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const diff = diffs[Number(turnId.slice(1)) % 3];
      const act = chooseBotActionSync(engine, turnId, diff, {
        iterations: 16,
        timeBudgetMs: 50,
      })!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(engine.getPhase()).toBe('round_over');
    const fin = engine.getClientView('p1');
    const br = fin.specific.briscola5?.breakdown;
    expect(br).toBeDefined();
    expect(br!.callerTeamPoints + br!.defendersPoints).toBe(120);
    expect(br!.deltas.length).toBe(5);
    // Sum of all player deltas in 2v3 (+2, +1, -1, -1, -1) is always 0!
    const deltaSum = br!.deltas.reduce((s, d) => s + d.delta, 0);
    expect(deltaSum).toBe(0);
  });

  it('Briscola a 5: full 5-bot smart auction (with raises/bluffs), partner call, post-trick-1 trump, and play completes cleanly', () => {
    const players = makePlayers(5);
    const engine = new Briscola5Engine(players, { maxPlayers: 5 });
    engine.start();

    const diffs: BotDifficulty[] = ['expert', 'medium', 'expert', 'medium', 'easy'];
    let sawChoosingTrump = false;
    let safety = 0;
    while (engine.getPhase() !== 'round_over' && safety < 220) {
      safety++;
      const phase = engine.getPhase();
      if (phase === 'trick_resolve') {
        engine.resolvePendingTransition();
        continue;
      }
      if (phase === 'choosing_trump') sawChoosingTrump = true;
      const turnId = engine.getClientView('p1').currentTurnPlayerId!;
      const diff = diffs[Number(turnId.slice(1)) - 1];
      const act = chooseBotActionSync(engine, turnId, diff, {
        iterations: 14,
        timeBudgetMs: 45,
      })!;
      expect(engine.handleAction(turnId, act).ok).toBe(true);
    }

    expect(sawChoosingTrump).toBe(true);
    expect(engine.getPhase()).toBe('round_over');
  });

  it('Italian voice auction parser recognizes digits, spoken numbers, pass, and validates bounds', () => {
    expect(parseVoiceAuctionTranscript('sessantacinque')).toEqual({
      kind: 'bid',
      value: 65,
      raw: 'sessantacinque',
    });
    expect(parseVoiceAuctionTranscript('chiamo 74')).toEqual({
      kind: 'bid',
      value: 74,
      raw: 'chiamo 74',
    });
    expect(parseVoiceAuctionTranscript('cento cinque')).toEqual({
      kind: 'bid',
      value: 105,
      raw: 'cento cinque',
    });
    expect(parseVoiceAuctionTranscript('centoventi')).toEqual({
      kind: 'bid',
      value: 120,
      raw: 'centoventi',
    });
    expect(parseVoiceAuctionTranscript('passo')).toEqual({
      kind: 'pass',
      raw: 'passo',
    });

    const tooLow = validateVoiceAuctionCommand({ kind: 'bid', value: 64, raw: '64' }, 66, true);
    expect(tooLow.valid).toBe(false);

    const validBid = validateVoiceAuctionCommand({ kind: 'bid', value: 68, raw: '68' }, 66, true);
    expect(validBid.valid).toBe(true);
    if (validBid.valid) {
      expect(validBid.action).toEqual({ type: 'BRISCOLA5_BID', bid: 68 });
    }
  });
});
