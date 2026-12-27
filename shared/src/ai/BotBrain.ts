import { BotDifficulty, GameAction } from '../types';
import { BaseGameEngine } from '../engine/BaseGameEngine';
import { sampleDeterminization } from './CardTracker';

export const BOT_DIFFICULTY_LABELS: Record<
  BotDifficulty,
  { label: string; shortLabel: string; description: string }
> = {
  easy: {
    label: 'Principiante',
    shortLabel: 'Facile',
    description: 'Mosse legali quasi casuali, ideale per rilassarsi',
  },
  medium: {
    label: 'Intermedio',
    shortLabel: 'Medio',
    description: 'Tattica di base senza memorizzare il mazzo',
  },
  expert: {
    label: 'Esperto (Pro)',
    shortLabel: 'Pro',
    description: 'Conta le carte e simula gli scenari possibili (ISMCTS)',
  },
};

export interface BotComputeOptions {
  iterations?: number;
  timeBudgetMs?: number;
  minDelayMs?: number;
  maxDelayMs?: number;
  rng?: () => number;
  shouldAbort?: () => boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pickNextActorAction(world: BaseGameEngine): { playerId: string; action: GameAction } | null {
  const players = world.getPlayers();
  for (const p of players) {
    const act = world.chooseMediumAction(p.id);
    if (act) return { playerId: p.id, action: act };
  }
  return null;
}

function chooseEasyAction(
  engine: BaseGameEngine,
  playerId: string,
  rng: () => number
): GameAction | null {
  const legal = engine.getLegalActions(playerId);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  // For Bisca bidding, mildly favor lower/middle bids rather than always maxing out
  if (legal[0].type === 'BISCA_BID') {
    const bidActions = legal.filter(
      (a): a is Extract<GameAction, { type: 'BISCA_BID' }> => a.type === 'BISCA_BID'
    );
    const maxBid = Math.max(...bidActions.map((a) => a.bid), 1);
    const weighted = bidActions.map((a) => ({
      action: a,
      weight: a.bid <= Math.ceil(maxBid / 2) ? 2.2 : 0.8,
    }));
    const totalW = weighted.reduce((s, x) => s + x.weight, 0);
    let r = rng() * totalW;
    for (const item of weighted) {
      r -= item.weight;
      if (r <= 0) return item.action;
    }
    return bidActions[0];
  }

  // For Briscola a 5 auction, easy bots pass often or bid minimum increment realistically
  if (
    legal.some((a) => a.type === 'BRISCOLA5_PASS' || a.type === 'BRISCOLA5_BID')
  ) {
    const passAct = legal.find((a) => a.type === 'BRISCOLA5_PASS');
    const bidActs = legal.filter(
      (a): a is Extract<GameAction, { type: 'BRISCOLA5_BID' }> =>
        a.type === 'BRISCOLA5_BID'
    );
    const minBidAct = bidActs.sort((a, b) => a.bid - b.bid)[0];
    if (passAct && (!minBidAct || minBidAct.bid > 70 || rng() < 0.65)) {
      return passAct;
    }
    return minBidAct ?? legal[0];
  }

  // For Briscola a 5 card calling, pick among high missing cards
  if (legal[0].type === 'BRISCOLA5_CALL') {
    const topCalls = legal.slice(0, Math.min(8, legal.length));
    return topCalls[Math.floor(rng() * topCalls.length)];
  }

  // Otherwise 100% legal uniform random (occasionally skipping obvious Durak pass/take logic)
  const idx = Math.floor(rng() * legal.length);
  return legal[idx];
}

function computeWorstTailAverage(samples: number[], tailRatio = 0.2): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const k = Math.max(1, Math.ceil(sorted.length * tailRatio));
  let sum = 0;
  for (let i = 0; i < k; i++) {
    sum += sorted[i];
  }
  return sum / k;
}

function simulateRollout(
  engine: BaseGameEngine,
  playerId: string,
  candidateAction: GameAction,
  obs: ReturnType<BaseGameEngine['getObservation']>,
  rng: () => number,
  maxPlies: number
): number {
  const det = sampleDeterminization(obs, rng);
  const world = engine.cloneWithDeterminization(playerId, det);

  const firstRes = world.handleAction(playerId, candidateAction);
  if (!firstRes.ok) return -999;

  if (world.getPhase() === 'trick_resolve') {
    world.resolvePendingTransition();
  }

  let plies = 0;
  while (plies < maxPlies) {
    const phase = world.getPhase();
    if (phase === 'round_over' || phase === 'game_over') break;
    if (phase === 'trick_resolve') {
      world.resolvePendingTransition();
      continue;
    }
    const next = pickNextActorAction(world);
    if (!next) break;
    const res = world.handleAction(next.playerId, next.action);
    if (!res.ok) break;
    if (world.getPhase() === 'trick_resolve') {
      world.resolvePendingTransition();
    }
    plies += 1;
  }

  return world.evaluateState(playerId);
}

function simulateBiscaRoundTricks(
  engine: BaseGameEngine,
  playerId: string,
  obs: ReturnType<BaseGameEngine['getObservation']>,
  rng: () => number
): number {
  const det = sampleDeterminization(obs, rng);
  const world = engine.cloneWithDeterminization(playerId, det);

  let safety = 0;
  while (safety < 80) {
    safety += 1;
    const phase = world.getPhase();
    if (phase === 'round_over' || phase === 'game_over') break;
    if (phase === 'trick_resolve') {
      world.resolvePendingTransition();
      continue;
    }
    const next = pickNextActorAction(world);
    if (!next) break;
    const res = world.handleAction(next.playerId, next.action);
    if (!res.ok) break;
    if (world.getPhase() === 'trick_resolve') {
      world.resolvePendingTransition();
    }
  }

  const view = world.getClientView(playerId);
  if (view.specific.bisca?.roundHistory.length) {
    const lastRound =
      view.specific.bisca.roundHistory[view.specific.bisca.roundHistory.length - 1];
    if (lastRound.results[playerId]) {
      return lastRound.results[playerId].tricks;
    }
  }
  return view.specific.bisca?.tricksWon[playerId] ?? 0;
}

function selectBestActionFromStats(
  legal: GameAction[],
  visits: number[],
  sums: number[],
  samples: number[][]
): GameAction {
  let bestIdx = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < legal.length; i++) {
    if (visits[i] === 0) continue;
    const mean = sums[i] / visits[i];
    const worstTail = computeWorstTailAverage(samples[i], 0.2);
    // 80% expected value + 20% worst-case tail ("less-bad" minimax robustness)
    const combined = 0.8 * mean + 0.2 * worstTail;
    if (combined > bestScore) {
      bestScore = combined;
      bestIdx = i;
    }
  }

  return legal[bestIdx];
}

function selectUCB1Index(visits: number[], sums: number[], totalVisits: number): number {
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let i = 0; i < visits.length; i++) {
    if (visits[i] === 0) return i;
    const m = sums[i] / visits[i];
    if (m < minVal) minVal = m;
    if (m > maxVal) maxVal = m;
  }
  const span = Math.max(1, maxVal - minVal);
  const logTotal = Math.log(Math.max(2, totalVisits));
  let bestIdx = 0;
  let bestUcb = -Infinity;

  for (let i = 0; i < visits.length; i++) {
    const normMean = (sums[i] / visits[i] - minVal) / span;
    const exploration = 1.15 * Math.sqrt(logTotal / visits[i]);
    const ucb = normMean + exploration;
    if (ucb > bestUcb) {
      bestUcb = ucb;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function chooseBestBiscaBidFromHistogram(
  legalBids: Extract<GameAction, { type: 'BISCA_BID' }>[],
  tricksSamples: number[]
): GameAction {
  let bestBid = legalBids[0];
  let bestExpected = -Infinity;

  for (const action of legalBids) {
    const bid = action.bid;
    let sumScore = 0;
    for (const t of tricksSamples) {
      sumScore += bid === t ? 10 + 2 * bid : -2 * Math.abs(bid - t);
    }
    const expected = tricksSamples.length > 0 ? sumScore / tricksSamples.length : 0;
    if (expected > bestExpected) {
      bestExpected = expected;
      bestBid = action;
    }
  }

  return bestBid;
}

export function chooseBotActionSync(
  engine: BaseGameEngine,
  playerId: string,
  difficulty: BotDifficulty,
  options: BotComputeOptions = {}
): GameAction | null {
  const rng = options.rng ?? Math.random;
  if (difficulty === 'easy') return chooseEasyAction(engine, playerId, rng);
  if (difficulty === 'medium') return engine.chooseMediumAction(playerId);

  const legal = engine.getLegalActions(playerId);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  // For Briscola a 5 auction/calling/trump choice & Bisca instant Asso choice, use calibrated evaluator
  if (
    legal[0].type === 'BRISCOLA5_PASS' ||
    legal[0].type === 'BRISCOLA5_BID' ||
    legal[0].type === 'BRISCOLA5_CALL' ||
    legal[0].type === 'BRISCOLA5_CHOOSE_TRUMP' ||
    legal[0].type === 'BISCA_CHOOSE_ASSO'
  ) {
    return engine.chooseMediumAction(playerId);
  }

  const obs = engine.getObservation(playerId);
  const timeBudgetMs = options.timeBudgetMs ?? 520;
  const deadline = Date.now() + timeBudgetMs;

  if (legal[0].type === 'BISCA_BID') {
    const legalBids = legal.filter(
      (a): a is Extract<GameAction, { type: 'BISCA_BID' }> => a.type === 'BISCA_BID'
    );
    const maxIters = options.iterations ?? 110;
    const tricksSamples: number[] = [];
    for (let i = 0; i < maxIters && Date.now() < deadline; i++) {
      tricksSamples.push(simulateBiscaRoundTricks(engine, playerId, obs, rng));
    }
    return chooseBestBiscaBidFromHistogram(legalBids, tricksSamples);
  }

  const maxIters = options.iterations ?? 160;
  const maxPlies = engine.gameType === 'durak' ? 10 : 12;
  const visits = new Array(legal.length).fill(0);
  const sums = new Array(legal.length).fill(0);
  const samples: number[][] = legal.map(() => []);
  let totalVisits = 0;

  // Phase A: balanced baseline per legal action
  const minPerAction = Math.max(1, Math.min(8, Math.floor(maxIters / legal.length)));
  for (let round = 0; round < minPerAction && totalVisits < maxIters; round++) {
    for (let i = 0; i < legal.length && totalVisits < maxIters; i++) {
      if (Date.now() >= deadline) break;
      const val = simulateRollout(engine, playerId, legal[i], obs, rng, maxPlies);
      visits[i] += 1;
      sums[i] += val;
      samples[i].push(val);
      totalVisits += 1;
    }
  }

  // Phase B: UCB1-guided ISMCTS sampling
  while (totalVisits < maxIters && Date.now() < deadline) {
    const idx = selectUCB1Index(visits, sums, totalVisits);
    const val = simulateRollout(engine, playerId, legal[idx], obs, rng, maxPlies);
    visits[idx] += 1;
    sums[idx] += val;
    samples[idx].push(val);
    totalVisits += 1;
  }

  return selectBestActionFromStats(legal, visits, sums, samples);
}

/**
 * Non-blocking async bot decision runner for mobile UI responsiveness.
 * Yields to the event loop every ~10 ISMCTS rollouts and enforces a natural pacing delay.
 */
export async function chooseBotActionAsync(
  engine: BaseGameEngine,
  playerId: string,
  difficulty: BotDifficulty,
  options: BotComputeOptions = {}
): Promise<GameAction | null> {
  const rng = options.rng ?? Math.random;
  const minDelayMs = options.minDelayMs ?? 1450;
  const maxDelayMs = options.maxDelayMs ?? 2050;
  const targetDelay =
    minDelayMs >= maxDelayMs
      ? minDelayMs
      : minDelayMs + Math.floor(rng() * (maxDelayMs - minDelayMs));
  const startedAt = Date.now();

  let chosen: GameAction | null = null;

  if (difficulty === 'easy') {
    chosen = chooseEasyAction(engine, playerId, rng);
  } else if (difficulty === 'medium') {
    chosen = engine.chooseMediumAction(playerId);
  } else {
    const legal = engine.getLegalActions(playerId);
    if (legal.length === 0) return null;
    if (legal.length === 1) {
      chosen = legal[0];
    } else if (
      legal[0].type === 'BRISCOLA5_PASS' ||
      legal[0].type === 'BRISCOLA5_BID' ||
      legal[0].type === 'BRISCOLA5_CALL' ||
      legal[0].type === 'BRISCOLA5_CHOOSE_TRUMP' ||
      legal[0].type === 'BISCA_CHOOSE_ASSO'
    ) {
      chosen = engine.chooseMediumAction(playerId);
    } else {
      const obs = engine.getObservation(playerId);
      const timeBudgetMs = options.timeBudgetMs ?? 520;
      const deadline = Date.now() + timeBudgetMs;

      if (legal[0].type === 'BISCA_BID') {
        const legalBids = legal.filter(
          (a): a is Extract<GameAction, { type: 'BISCA_BID' }> => a.type === 'BISCA_BID'
        );
        const maxIters = options.iterations ?? 110;
        const tricksSamples: number[] = [];
        for (let i = 0; i < maxIters && Date.now() < deadline; i++) {
          if (options.shouldAbort?.()) return null;
          tricksSamples.push(simulateBiscaRoundTricks(engine, playerId, obs, rng));
          if (i % 10 === 9) await sleep(0);
        }
        chosen = chooseBestBiscaBidFromHistogram(legalBids, tricksSamples);
      } else {
        const maxIters = options.iterations ?? 160;
        const maxPlies = engine.gameType === 'durak' ? 10 : 12;
        const visits = new Array(legal.length).fill(0);
        const sums = new Array(legal.length).fill(0);
        const samples: number[][] = legal.map(() => []);
        let totalVisits = 0;

        const minPerAction = Math.max(1, Math.min(8, Math.floor(maxIters / legal.length)));
        for (let round = 0; round < minPerAction && totalVisits < maxIters; round++) {
          for (let i = 0; i < legal.length && totalVisits < maxIters; i++) {
            if (options.shouldAbort?.()) return null;
            if (Date.now() >= deadline) break;
            const val = simulateRollout(engine, playerId, legal[i], obs, rng, maxPlies);
            visits[i] += 1;
            sums[i] += val;
            samples[i].push(val);
            totalVisits += 1;
            if (totalVisits % 10 === 0) await sleep(0);
          }
        }

        while (totalVisits < maxIters && Date.now() < deadline) {
          if (options.shouldAbort?.()) return null;
          const idx = selectUCB1Index(visits, sums, totalVisits);
          const val = simulateRollout(engine, playerId, legal[idx], obs, rng, maxPlies);
          visits[idx] += 1;
          sums[idx] += val;
          samples[idx].push(val);
          totalVisits += 1;
          if (totalVisits % 10 === 0) await sleep(0);
        }

        chosen = selectBestActionFromStats(legal, visits, sums, samples);
      }
    }
  }

  if (options.shouldAbort?.()) return null;

  const elapsed = Date.now() - startedAt;
  const remaining = targetDelay - elapsed;
  if (remaining > 0) {
    await sleep(remaining);
  }

  if (options.shouldAbort?.()) return null;
  return chosen;
}
