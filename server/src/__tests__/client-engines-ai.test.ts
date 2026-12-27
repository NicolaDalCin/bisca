import { describe, expect, it } from 'vitest';
import {
  BiscaEngine,
  BotDifficulty,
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
} from '@bisca/shared';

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

describe('Bisca Trevigiana — Asso di Denari Rule', () => {
  it('Asso di Denari beats trump Ace and lead Ace when rule is "highest"', () => {
    const winner = determineBiscaTrickWinner(
      [
        { playerId: 'p1', card: { id: 'spade-1', suit: 'spade', rank: 1, deck: 'italian40' } },
        { playerId: 'p2', card: { id: 'coppe-1', suit: 'coppe', rank: 1, deck: 'italian40' } },
        { playerId: 'p3', card: { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' } },
      ],
      'coppe',
      'highest'
    );
    expect(winner).toBe('p3');
  });

  it('Asso di Denari loses to every other card (even off-suit 2 when Denari is trump) when rule is "lowest"', () => {
    // Case A: Asso di Denari led first, Denari is trump, opponent plays off-suit 2 of Bastoni
    const winnerA = determineBiscaTrickWinner(
      [
        { playerId: 'p1', card: { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' } },
        { playerId: 'p2', card: { id: 'bastoni-2', suit: 'bastoni', rank: 2, deck: 'italian40' } },
      ],
      'denari',
      'lowest'
    );
    expect(winnerA).toBe('p2');

    // Case B: p1 leads 4 of Coppe, p2 plays Asso di Denari (even with Denari trump), p3 plays 2 of Spade
    const winnerB = determineBiscaTrickWinner(
      [
        { playerId: 'p1', card: { id: 'coppe-4', suit: 'coppe', rank: 4, deck: 'italian40' } },
        { playerId: 'p2', card: { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' } },
        { playerId: 'p3', card: { id: 'spade-2', suit: 'spade', rank: 2, deck: 'italian40' } },
      ],
      'denari',
      'lowest'
    );
    expect(winnerB).toBe('p1');
  });

  it('Medium & Expert Bisca bots play Asso di Denari accurately under both rules', () => {
    const players = makePlayers(2);

    // Controlled 1-trick test: p1 led coppe-10 (Re), p2 holds denari-1 and bastoni-2, needs 1 trick (bid=1, won=0)
    for (const rule of ['highest', 'lowest'] as const) {
      const base = new BiscaEngine(players, {
        maxPlayers: 2,
        biscaMaxCards: 3,
        biscaPattern: 'up-only',
        biscaAssoDenariRule: rule,
      });
      base.start();

      // Advance past round 1 (p1 leads) and round 2 (p2 leads) into round 3 (p1 leads, 3 cards)
      for (let r = 0; r < 2; r++) {
        let safety = 0;
        while (base.getPhase() !== 'round_over' && safety++ < 30) {
          if (base.getPhase() === 'trick_resolve') {
            base.resolvePendingTransition();
          } else {
            const tid = base.getClientView('p1').currentTurnPlayerId!;
            base.handleAction(tid, base.chooseMediumAction(tid)!);
          }
        }
        base.handleAction('p1', { type: 'NEXT_ROUND' });
      }

      // Rig hands so both cards legally follow suit Denari
      const p1Lead = rule === 'highest'
        ? { id: 'denari-10', suit: 'denari' as const, rank: 10, deck: 'italian40' as const }
        : { id: 'denari-4', suit: 'denari' as const, rank: 4, deck: 'italian40' as const };
      const detEngine = base.cloneWithDeterminization('p2', {
        hands: {
          p1:
            rule === 'highest'
              ? [
                  p1Lead,
                  { id: 'bastoni-5', suit: 'bastoni', rank: 5, deck: 'italian40' },
                  { id: 'spade-6', suit: 'spade', rank: 6, deck: 'italian40' },
                ]
              : [p1Lead, { id: 'bastoni-5', suit: 'bastoni', rank: 5, deck: 'italian40' }],
          p2:
            rule === 'highest'
              ? [
                  { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' },
                  { id: 'denari-5', suit: 'denari', rank: 5, deck: 'italian40' },
                  { id: 'bastoni-10', suit: 'bastoni', rank: 10, deck: 'italian40' },
                ]
              : [
                  { id: 'denari-1', suit: 'denari', rank: 1, deck: 'italian40' },
                  { id: 'denari-5', suit: 'denari', rank: 5, deck: 'italian40' },
                ],
        },
        deck: [],
      }) as BiscaEngine;

      // Under highest: p1 bids 1, p2 bids 3 (must win trick 1 with denari-1).
      // Under lowest: p1 bids 0, p2 bids 1 (winning trick 1 with denari-5 + dumping denari-1 on trick 2 guarantees +12!).
      const p1Bid = rule === 'highest' ? 1 : 0;
      const p2Bid = rule === 'highest' ? 3 : 1;
      expect(detEngine.getClientView('p1').currentTurnPlayerId).toBe('p1');
      expect(detEngine.handleAction('p1', { type: 'BISCA_BID', bid: p1Bid }).ok).toBe(true);
      expect(detEngine.handleAction('p2', { type: 'BISCA_BID', bid: p2Bid }).ok).toBe(true);
      expect(detEngine.handleAction('p1', { type: 'PLAY_CARD', cardId: p1Lead.id }).ok).toBe(true);

      const medAct = detEngine.chooseMediumAction('p2');
      const expAct = chooseBotActionSync(detEngine, 'p2', 'expert', {
        iterations: 48,
        timeBudgetMs: 250,
      });

      if (rule === 'highest') {
        expect(medAct).toEqual({ type: 'PLAY_CARD', cardId: 'denari-1' });
        expect(expAct).toEqual({ type: 'PLAY_CARD', cardId: 'denari-1' });
      } else {
        expect(medAct).toEqual({ type: 'PLAY_CARD', cardId: 'denari-5' });
        expect(expAct).toEqual({ type: 'PLAY_CARD', cardId: 'denari-5' });
      }
    }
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

  it('Durak: completes a full 3-player game with mixed easy/medium/expert bots', () => {
    const players = makePlayers(3);
    const engine = new DurakEngine(players, { maxPlayers: 3, durakDeckSize: 36 });
    engine.start();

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

  it('Bisca: completes games under BOTH highest and lowest Asso di Denari rules with expert async runner', async () => {
    for (const rule of ['highest', 'lowest'] as const) {
      const players = makePlayers(3);
      const engine = new BiscaEngine(players, {
        maxPlayers: 3,
        biscaMaxCards: 3,
        biscaPattern: 'up-down',
        biscaAssoDenariRule: rule,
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
      while (engine.getPhase() !== 'game_over' && safety < 400) {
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
          iterations: 18,
          timeBudgetMs: 60,
        })!;
        expect(engine.handleAction(turnId, act).ok).toBe(true);
      }

      expect(engine.getPhase()).toBe('game_over');
      const v = engine.getClientView('p1');
      expect(v.specific.bisca?.assoDenariRule).toBe(rule);
    }
  });
});
