export type ItalianSuit = 'coppe' | 'denari' | 'bastoni' | 'spade';
export type FrenchSuit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type Suit = ItalianSuit | FrenchSuit;
export type DeckStyle = 'trevigiane' | 'francesi';
export type DeckKind = 'italian40' | 'french36' | 'french52';

export interface Card {
  id: string;
  suit: Suit;
  /**
   * For italian40: 1=Asso, 2..7, 8=Fante, 9=Cavallo, 10=Re
   * For french36: 6..10, 11=J, 12=Q, 13=K, 14=A
   * For french52: 2..10, 11=J, 12=Q, 13=K, 14=A
   */
  rank: number;
  deck: DeckKind;
}

export type GameType =
  | 'briscola'
  | 'briscola5'
  | 'scopa'
  | 'tressette'
  | 'durak'
  | 'bisca';

export type BotDifficulty = 'easy' | 'medium' | 'expert';

export type BiscaAssoDenariRule = 'highest' | 'lowest';

export type PlayerCount = 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface GameVariants {
  maxPlayers: PlayerCount;
  briscolaBestOf?: 1 | 3;
  scopaTargetScore?: 11 | 21;
  tressetteTargetScore?: 21 | 31;
  durakDeckSize?: 36 | 52;
  biscaMaxCards?: number;
  biscaPattern?: 'up-down' | 'up-only';
  biscaAssoDenariRule?: BiscaAssoDenariRule;
}

export interface PlayerMediaState {
  audioEnabled: boolean;
  videoEnabled: boolean;
}

export interface Player {
  id: string;
  nickname: string;
  avatarColor: string;
  avatarIcon: string;
  seatIndex: number;
  team?: 0 | 1;
  connected: boolean;
  isHost: boolean;
  isBot?: boolean;
  botDifficulty?: BotDifficulty;
  mediaState: PlayerMediaState;
}

export interface RoomSettings {
  gameType: GameType;
  variants: GameVariants;
}

export interface RoomPublicState {
  code: string;
  status: 'lobby' | 'playing';
  hostId: string;
  players: Player[];
  settings: RoomSettings;
  createdAt: number;
}

export interface GameEventEffect {
  type:
    | 'card_play'
    | 'trick_win'
    | 'scopa'
    | 'bito'
    | 'take'
    | 'bid'
    | 'round_over'
    | 'game_over';
  actorId?: string;
  message?: string;
  seq: number;
}

export interface TrickCard {
  playerId: string;
  card: Card;
}

export interface ScopaTeamBreakdown {
  key: string;
  label: string;
  cardsCount: number;
  denariCount: number;
  hasSettebello: boolean;
  hasReBello: boolean;
  napoliCount: number;
  primieraScore: number;
  scopeCount: number;
  pointsCards: number;
  pointsDenari: number;
  pointsSettebello: number;
  pointsReBello: number;
  pointsNapoli: number;
  pointsPrimiera: number;
  pointsScope: number;
  totalRoundPoints: number;
  cumulativeScore: number;
}

export interface ScopaActivePlay {
  playerId: string;
  playedCard: Card;
  capturedCards: Card[];
  isDrop: boolean;
  isSelfAce: boolean;
  isAceSweep: boolean;
  isScopa: boolean;
  denariCapturedCount: number;
  capturedSettebello: boolean;
  capturedReBello: boolean;
}

export interface TressetteTeamBreakdown {
  key: string;
  label: string;
  rawThirds: number;
  roundPoints: number;
  gotLastTrick: boolean;
  cumulativeScore: number;
}

export interface BriscolaTeamBreakdown {
  key: string;
  label: string;
  roundPoints: number;
  setsWon: number;
}

export interface Briscola5PlayerDelta {
  playerId: string;
  label: string;
  role: 'Chiamante' | 'Socio' | 'Difensore';
  delta: number;
  totalScore: number;
}

export interface Briscola5Breakdown {
  callerId: string;
  partnerId: string;
  isSoloCall: boolean;
  calledCard: Card;
  targetBid: number;
  callerTeamPoints: number;
  defendersPoints: number;
  callerWon: boolean;
  deltas: Briscola5PlayerDelta[];
}

export interface BiscaRoundResult {
  round: number;
  cards: number;
  results: Record<
    string,
    {
      bid: number;
      tricks: number;
      livesLost: number;
      livesGained: number;
      livesAfter: number;
      eliminated: boolean;
    }
  >;
}

export interface DurakBoutPair {
  attack: Card;
  defense: Card | null;
}

export interface GameSpecificView {
  // Trick-taking games (Briscola, Briscola a 5, Tressette, Bisca)
  tableCards?: TrickCard[];
  /** Winner of the completed trick during trick_resolve pause (for UI highlight) */
  pendingTrickWinnerId?: string | null;
  lastTrick?: {
    cards: TrickCard[];
    winnerId: string;
  };
  capturedCounts?: Record<string, number>;
  /** In 3-player Briscola / Tressette, the single 2 removed to bring deck from 40 to 39 cards */
  removedCard?: Card | null;

  // Briscola
  briscolaSetsWon?: Record<string, number>;
  briscolaTargetSets?: number;
  briscolaBreakdown?: BriscolaTeamBreakdown[];

  // Briscola a 5 (Chiamata)
  briscola5?: {
    highestBid: number;
    highestBidderId: string | null;
    passedPlayerIds: string[];
    playerBids: Record<string, number | 'pass' | null>;
    callerId: string | null;
    calledCard: Card | null;
    /** Only visible to the secret partner themselves until the called card is played (or at round end) */
    partnerId: string | null;
    partnerRevealed: boolean;
    isSoloCall: boolean;
    minNextBid: number;
    canPass: boolean;
    /** Trick index 1..8 — during trick 1 trumpSuit is null and chosen by caller after trick 1 */
    trickNumber: number;
    breakdown?: Briscola5Breakdown;
  };

  // Scopa
  scopaTableCards?: Card[];
  scopaCounts?: Record<string, number>;
  scopaTargetScore?: number;
  /** Showcase state during trick_resolve so played card & captured Denari/Asso stay clearly visible */
  scopaActivePlay?: ScopaActivePlay;
  /** Short "Ultima giocata" summary updated on every Scopa turn */
  lastScopaMoveSummary?: string;
  lastScopaCapture?: {
    playerId: string;
    playedCard: Card;
    capturedCards: Card[];
    isScopa: boolean;
  };
  pendingCaptureChoices?: {
    playedCard: Card;
    options: Card[][];
  };
  scopaBreakdown?: ScopaTeamBreakdown[];

  // Tressette
  tressetteTargetScore?: number;
  tressetteLastDrawn?: { playerId: string; card: Card }[];
  tressetteBreakdown?: TressetteTeamBreakdown[];

  // Durak
  durak?: {
    attackerId: string;
    defenderId: string;
    activeThrowerIds: string[];
    passedThrowerIds: string[];
    boutPairs: DurakBoutPair[];
    defenderTaking: boolean;
    canPassBito: boolean;
    canTake: boolean;
    defendableAttackIndices: Record<string, number[]>;
    finishedPlayerIds: string[];
    durakPlayerId: string | null;
    discardCount: number;
  };

  // Bisca (Trevigiana — 3 vite, Denari > Spade > Coppe > Bastoni, Asso di Denari scelto sul momento, 1 carta al buio)
  bisca?: {
    cardsThisRound: number;
    roundIndex: number;
    dealerId: string;
    bids: Record<string, number | null>;
    tricksWon: Record<string, number>;
    lives: Record<string, number>;
    eliminatedPlayerIds: string[];
    forbiddenBid: number | null;
    /** True on 1-card round: own card is hidden, opponents' cards are visible! */
    isBlindRound: boolean;
    /** On 1-card blind round, maps other active player IDs to their visible card */
    blindVisibleOpponentCards: Record<string, Card>;
    /** Value chosen on the spot if Asso di Denari was played in the current trick */
    currentTrickAssoChoice: BiscaAssoDenariRule | null;
    /** True if the current player just flipped Asso di Denari (e.g. in blind round) and must pick MAX or ZERO */
    pendingAssoChoicePlayerId: string | null;
    roundHistory: BiscaRoundResult[];
  };
}

export type GamePhase =
  | 'playing'
  | 'bidding'
  | 'calling_card'
  | 'choosing_trump'
  | 'choosing_asso'
  | 'choosing_capture'
  | 'trick_resolve'
  | 'round_over'
  | 'game_over';

export interface GameClientView {
  gameType: GameType;
  phase: GamePhase;
  currentTurnPlayerId: string | null;
  thinkingBotId?: string | null;
  deckCount: number;
  trumpCard: Card | null;
  trumpSuit: Suit | null;
  myHand: Card[];
  playableCardIds: string[];
  handCounts: Record<string, number>;
  scores: Record<string, number>;
  isTeamGame: boolean;
  roundNumber: number;
  lastActionText: string;
  lastEventEffect?: GameEventEffect;
  winnerIds: string[];
  winnerLabel?: string;
  specific: GameSpecificView;
}

// Player Actions dispatched to GameEngine
export type GameAction =
  | {
      type: 'PLAY_CARD';
      cardId: string;
      targetAttackIndex?: number;
      /** For Bisca when playing Asso di Denari: chosen on the spot ('highest' = prende tutto, 'lowest' = vale zero) */
      assoValue?: BiscaAssoDenariRule;
    }
  | { type: 'BISCA_CHOOSE_ASSO'; value: BiscaAssoDenariRule }
  | { type: 'CHOOSE_CAPTURE'; optionIndex: number }
  | { type: 'DURAK_PASS' }
  | { type: 'DURAK_TAKE' }
  | { type: 'BISCA_BID'; bid: number }
  | { type: 'BRISCOLA5_BID'; bid: number }
  | { type: 'BRISCOLA5_PASS' }
  | { type: 'BRISCOLA5_CALL'; suit: ItalianSuit; rank: number }
  | { type: 'BRISCOLA5_CHOOSE_TRUMP'; suit: ItalianSuit }
  | { type: 'NEXT_ROUND' };

// WebRTC Signaling payloads (used by legacy server & P2P media relay)
export interface WebRTCSignalPayload {
  roomCode: string;
  targetPlayerId: string;
  fromPlayerId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

// Serverless P2P DataChannel wire messages (Client -> Host)
export type P2PClientMessage =
  | {
      type: 'join';
      player: Pick<Player, 'id' | 'nickname' | 'avatarColor' | 'avatarIcon'>;
    }
  | { type: 'action'; action: GameAction }
  | { type: 'media-state'; mediaState: PlayerMediaState }
  | { type: 'leave' }
  | {
      type: 'rtc-signal';
      targetPlayerId: string;
      sdp?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
    };

// Serverless P2P DataChannel wire messages (Host -> Client)
export type P2PHostMessage =
  | { type: 'room-state'; room: RoomPublicState }
  | { type: 'game-state'; view: GameClientView }
  | { type: 'error'; message: string }
  | {
      type: 'rtc-signal';
      fromPlayerId: string;
      sdp?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
    }
  | { type: 'peer-left'; playerId: string };

// Lightweight signaling envelope exchanged over free public signaling relay
export interface P2PSignalingEnvelope {
  v: 1;
  kind: 'offer' | 'answer';
  fromPeerId: string;
  toPeerId: string;
  playerMeta?: Pick<Player, 'id' | 'nickname' | 'avatarColor' | 'avatarIcon'>;
  sdp: RTCSessionDescriptionInit;
  ts: number;
}

// Socket.io Client -> Server events (kept for backward compatibility with server/)
export interface ClientToServerEvents {
  'room:create': (
    payload: {
      playerId: string;
      nickname: string;
      avatarColor: string;
      avatarIcon: string;
    },
    ack: (res: { ok: true; roomCode: string } | { ok: false; error: string }) => void
  ) => void;
  'room:join': (
    payload: {
      roomCode: string;
      playerId: string;
      nickname: string;
      avatarColor: string;
      avatarIcon: string;
    },
    ack: (res: { ok: true; room: RoomPublicState } | { ok: false; error: string }) => void
  ) => void;
  'room:leave': (payload: { roomCode: string; playerId: string }) => void;
  'room:update-settings': (payload: { roomCode: string; settings: RoomSettings }) => void;
  'room:add-bot': (payload: { roomCode: string }) => void;
  'room:remove-bot': (payload: { roomCode: string; botId: string }) => void;
  'room:media-state': (payload: { roomCode: string; mediaState: PlayerMediaState }) => void;
  'game:start': (
    payload: { roomCode: string },
    ack?: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  'game:action': (
    payload: { roomCode: string; action: GameAction },
    ack?: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  'game:return-lobby': (payload: { roomCode: string }) => void;
  'game:rematch': (payload: { roomCode: string }) => void;
  'webrtc:offer': (payload: WebRTCSignalPayload) => void;
  'webrtc:answer': (payload: WebRTCSignalPayload) => void;
  'webrtc:ice-candidate': (payload: WebRTCSignalPayload) => void;
}

// Socket.io Server -> Client events
export interface ServerToClientEvents {
  'room:state': (room: RoomPublicState) => void;
  'game:state': (view: GameClientView) => void;
  'room:error': (payload: { message: string }) => void;
  'webrtc:offer': (payload: WebRTCSignalPayload & { fromPlayerId: string }) => void;
  'webrtc:answer': (payload: WebRTCSignalPayload & { fromPlayerId: string }) => void;
  'webrtc:ice-candidate': (payload: WebRTCSignalPayload & { fromPlayerId: string }) => void;
  'webrtc:peer-left': (payload: { playerId: string }) => void;
}
