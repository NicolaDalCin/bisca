import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  BiscaAssoDenariRule,
  Card,
  DeckStyle,
  GameAction,
  GameClientView,
  getCardFullNameIT,
  isAssoDiDenari,
  ITALIAN_SUITS,
  ItalianSuit,
  Player,
  RoomPublicState,
  TrickCard,
} from '@bisca/shared';
import { useVoiceAuction } from '../../hooks/useVoiceAuction';
import { GAMES_META } from '../../lib/gameRules';
import { COLORS, RADIUS } from '../../theme/tokens';
import { useResponsiveLayout } from '../../theme/useResponsiveLayout';
import { CardSpecialBadge, PlayingCard } from '../cards/PlayingCard';
import { SuitSymbol } from '../cards/SuitSymbols';
import { FeltBackground } from './FeltBackground';
import { PlayerSeat } from './PlayerSeat';
import { RulesModal } from './RulesModal';
import { ScopaCaptureModal } from './ScopaCaptureModal';
import { ScoreboardModal } from './ScoreboardModal';

interface GameTableProps {
  room: RoomPublicState;
  view: GameClientView;
  myPlayerId: string;
  deckStyle: DeckStyle;
  onToggleDeckStyle: () => void;
  soundMuted: boolean;
  onToggleMute: () => void;
  audioEnabled: boolean;
  videoEnabled: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  localStream: any | null;
  remoteStreams: Record<string, any>;
  onSendAction: (action: GameAction) => void;
  onRematch: () => void;
  onReturnLobby: () => void;
  onLeave: () => void;
  onCardPlayFeedback: () => void;
  onCaptureFeedback: () => void;
  onScopaFeedback: () => void;
  onTurnFeedback: () => void;
}

type HandSortMode = 'none' | 'suit' | 'rank';

const TRICK_TILTS = ['-3deg', '2deg', '-1.5deg', '3deg', '-2deg', '1.5deg', '-2.5deg', '2.5deg'];
const CALL_RANKS: { rank: number; label: string }[] = [
  { rank: 1, label: 'Asso' },
  { rank: 3, label: '3' },
  { rank: 10, label: 'Re' },
  { rank: 9, label: 'Cav.' },
  { rank: 8, label: 'Fan.' },
  { rank: 7, label: '7' },
  { rank: 6, label: '6' },
  { rank: 5, label: '5' },
  { rank: 4, label: '4' },
  { rank: 2, label: '2' },
];

const SUIT_ORDER: Record<string, number> = {
  denari: 0,
  spade: 1,
  coppe: 2,
  bastoni: 3,
};

const SUIT_NAMES_IT: Record<ItalianSuit, string> = {
  denari: 'Denari',
  spade: 'Spade',
  coppe: 'Coppe',
  bastoni: 'Bastoni',
};

const DISPLAY_SUITS: ItalianSuit[] = ['denari', 'spade', 'coppe', 'bastoni'];

function chunkTrickCards(cards: TrickCard[], isLandscape: boolean): TrickCard[][] {
  if (cards.length === 0) return [];
  if (isLandscape && cards.length <= 5) return [cards];
  if (cards.length <= 3) return [cards];
  if (cards.length === 4) return [cards.slice(0, 2), cards.slice(2, 4)];
  if (cards.length <= 6) return [cards.slice(0, 3), cards.slice(3)];
  return [cards.slice(0, 4), cards.slice(4)];
}

export const GameTable: React.FC<GameTableProps> = ({
  room,
  view,
  myPlayerId,
  soundMuted,
  onToggleMute,
  audioEnabled,
  videoEnabled,
  onToggleAudio,
  onToggleVideo,
  localStream,
  remoteStreams,
  onSendAction,
  onRematch,
  onReturnLobby,
  onLeave,
  onCardPlayFeedback,
  onCaptureFeedback,
  onScopaFeedback,
  onTurnFeedback,
}) => {
  const { isLandscape, isShortHeight, width } = useResponsiveLayout();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedDefenseCardId, setSelectedDefenseCardId] = useState<string | null>(null);
  const [pendingBiscaAssoCardId, setPendingBiscaAssoCardId] = useState<string | null>(null);
  const [scopaBanner, setScopaBanner] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<HandSortMode>('suit');

  // Briscola a 5 local UI draft state for auction & calling card
  const [draftBid, setDraftBid] = useState<number>(61);
  const [callSuit, setCallSuit] = useState<ItalianSuit>('denari');
  const [callRank, setCallRank] = useState<number>(1);

  const lastSeqRef = useRef<number>(0);
  const prevTurnRef = useRef<string | null>(null);
  const scopaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isHost = room.hostId === myPlayerId;
  const gameMeta = GAMES_META[view.gameType];
  const playableSet = useMemo(() => new Set(view.playableCardIds), [view.playableCardIds]);
  const myHandIdSet = useMemo(() => new Set(view.myHand.map((c) => c.id)), [view.myHand]);
  const isMyTurn = view.currentTurnPlayerId === myPlayerId;

  const briscola5 = view.specific.briscola5;
  const bisca = view.specific.bisca;
  const isBlindBiscaRound = Boolean(view.gameType === 'bisca' && bisca?.isBlindRound);
  const isMyBriscola5AuctionTurn =
    view.gameType === 'briscola5' && view.phase === 'bidding' && isMyTurn && Boolean(briscola5);

  useEffect(() => {
    if (briscola5) {
      setDraftBid((prev) => Math.max(briscola5.minNextBid, Math.min(120, prev)));
    }
  }, [briscola5?.minNextBid]);

  // Clear pending Bisca Asso prompt if turn/phase changes or card leaves hand
  useEffect(() => {
    if (
      view.phase !== 'playing' ||
      !isMyTurn ||
      (pendingBiscaAssoCardId && !myHandIdSet.has(pendingBiscaAssoCardId))
    ) {
      setPendingBiscaAssoCardId(null);
    }
  }, [view.phase, isMyTurn, pendingBiscaAssoCardId, myHandIdSet]);

  // Hands-free Italian Voice Bidding in Briscola a 5 whenever mic is ON on your auction turn
  const voiceAuction = useVoiceAuction({
    active: isMyBriscola5AuctionTurn && audioEnabled,
    minNextBid: briscola5?.minNextBid ?? 61,
    canPass: briscola5?.canPass ?? true,
    onValidAction: onSendAction,
  });

  // Cleanup Scopa toast timer on unmount
  useEffect(() => {
    return () => {
      if (scopaTimerRef.current) {
        clearTimeout(scopaTimerRef.current);
        scopaTimerRef.current = null;
      }
    };
  }, []);

  // Always clear Scopa toast when starting a new round or reaching round/game end
  useEffect(() => {
    if (view.phase === 'round_over' || view.phase === 'game_over') {
      if (scopaTimerRef.current) {
        clearTimeout(scopaTimerRef.current);
        scopaTimerRef.current = null;
      }
      setScopaBanner(null);
    }
  }, [view.roundNumber, view.phase]);

  useEffect(() => {
    const eff = view.lastEventEffect;
    if (!eff || eff.seq === lastSeqRef.current) return;
    lastSeqRef.current = eff.seq;

    if (eff.type === 'scopa') {
      onScopaFeedback();
      setScopaBanner(eff.message || 'SCOPA!');
      if (scopaTimerRef.current) clearTimeout(scopaTimerRef.current);
      scopaTimerRef.current = setTimeout(() => {
        scopaTimerRef.current = null;
        setScopaBanner(null);
      }, 2000);
    } else {
      // Immediately clear any lingering Scopa toast on every subsequent card play/capture/round transition
      if (scopaTimerRef.current) {
        clearTimeout(scopaTimerRef.current);
        scopaTimerRef.current = null;
      }
      setScopaBanner(null);

      if (eff.type === 'trick_win' || eff.type === 'bito') {
        onCaptureFeedback();
      } else if (eff.type === 'game_over') {
        onScopaFeedback();
      } else if (eff.type === 'card_play' || eff.type === 'bid') {
        onCardPlayFeedback();
      }
    }
  }, [view.lastEventEffect, onCardPlayFeedback, onCaptureFeedback, onScopaFeedback]);

  useEffect(() => {
    if (
      view.currentTurnPlayerId === myPlayerId &&
      prevTurnRef.current !== myPlayerId &&
      (view.phase === 'playing' ||
        view.phase === 'bidding' ||
        view.phase === 'calling_card' ||
        view.phase === 'choosing_trump' ||
        view.phase === 'choosing_asso')
    ) {
      onTurnFeedback();
    }
    prevTurnRef.current = view.currentTurnPlayerId;
  }, [view.currentTurnPlayerId, view.phase, myPlayerId, onTurnFeedback]);

  useEffect(() => {
    if (selectedDefenseCardId && !playableSet.has(selectedDefenseCardId)) {
      setSelectedDefenseCardId(null);
    }
  }, [playableSet, selectedDefenseCardId]);

  const { me, opponents } = useMemo(() => {
    const ordered = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const myIdx = Math.max(0, ordered.findIndex((p) => p.id === myPlayerId));
    const rotated = ordered.map((_, offset) => ordered[(myIdx + offset) % ordered.length]);
    return {
      me: rotated[0],
      opponents: rotated.slice(1),
    };
  }, [room.players, myPlayerId]);

  // Identify my teammate (4p team games OR known partner in Briscola a 5!)
  const teammateId = useMemo<string | null>(() => {
    if (view.isTeamGame && me?.team !== undefined) {
      const mate = room.players.find((p) => p.id !== myPlayerId && p.team === me.team);
      return mate?.id ?? null;
    }
    if (view.gameType === 'briscola5' && briscola5 && !briscola5.isSoloCall) {
      if (briscola5.partnerId === myPlayerId && briscola5.callerId && briscola5.callerId !== myPlayerId) {
        return briscola5.callerId;
      }
      if (briscola5.callerId === myPlayerId && briscola5.partnerRevealed && briscola5.partnerId) {
        return briscola5.partnerId;
      }
    }
    return null;
  }, [view.isTeamGame, view.gameType, me?.team, room.players, myPlayerId, briscola5]);

  const lastActorIsTeammate = Boolean(
    teammateId && view.lastEventEffect?.actorId === teammateId
  );

  // Sorted hand based on player's chosen sort mode (Seme / Numero / Nessuno)
  const displayedHand = useMemo(() => {
    const copy = [...view.myHand];
    if (sortMode === 'suit') {
      copy.sort((a, b) => {
        const sDiff = (SUIT_ORDER[a.suit] ?? 9) - (SUIT_ORDER[b.suit] ?? 9);
        if (sDiff !== 0) return sDiff;
        return a.rank - b.rank;
      });
    } else if (sortMode === 'rank') {
      copy.sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        return (SUIT_ORDER[a.suit] ?? 9) - (SUIT_ORDER[b.suit] ?? 9);
      });
    }
    return copy;
  }, [view.myHand, sortMode]);

  const getSpecialBadge = (
    card: Card,
    isOnTable = false
  ): CardSpecialBadge => {
    if (view.gameType === 'bisca' && isAssoDiDenari(card) && isOnTable) {
      const choice = bisca?.currentTrickAssoChoice;
      if (choice === 'highest') return 'asso-high';
      if (choice === 'lowest') return 'asso-low';
    }
    if (view.gameType === 'scopa' && card.suit === 'denari' && card.rank === 7) {
      return 'settebello';
    }
    if (view.gameType === 'scopa' && card.suit === 'denari' && card.rank === 10) {
      return 'rebello';
    }
    return null;
  };

  /**
   * Public non-point status ONLY — live points remain strictly hidden until ScoreboardModal!
   */
  const getPlayerStatusText = (p: Player): string | undefined => {
    if (view.gameType === 'durak' && view.specific.durak?.finishedPlayerIds.includes(p.id)) {
      return 'Salvo';
    }
    if (view.gameType === 'bisca' && bisca) {
      if (bisca.eliminatedPlayerIds.includes(p.id)) return undefined;
      const bid = bisca.bids[p.id];
      const tricks = bisca.tricksWon[p.id] ?? 0;
      if (bid === null || bid === undefined) return opponents.length >= 5 ? '...' : 'Attesa';
      return opponents.length >= 5 ? `${tricks}/${bid}` : `Prese ${tricks}/${bid}`;
    }
    if (view.gameType === 'briscola5' && briscola5) {
      if (view.phase === 'bidding') {
        const b = briscola5.playerBids[p.id];
        if (b === 'pass') return 'Passato';
        if (typeof b === 'number') return `Chiama ${b}`;
        return undefined;
      }
      if (briscola5.callerId === p.id) {
        return `Chiama ${briscola5.highestBid}`;
      }
    }
    return undefined;
  };

  const getPlayerRoleBadge = (p: Player): string | null => {
    if (view.gameType === 'briscola5' && briscola5) {
      if (briscola5.callerId === p.id) return 'Chiamante';
      if (briscola5.partnerId === p.id && !briscola5.isSoloCall) {
        return briscola5.partnerRevealed ? 'Socio' : 'Socio (Tu)';
      }
      if (view.currentTurnPlayerId === p.id) {
        if (view.phase === 'bidding') return p.id === myPlayerId ? 'Offri' : 'Asta';
        if (view.phase === 'calling_card') return 'Chiama';
        if (view.phase === 'choosing_trump') return 'Briscola';
        return p.id === myPlayerId ? 'Tocca a te' : 'Turno';
      }
      return null;
    }
    if (view.gameType === 'durak' && view.specific.durak) {
      if (view.specific.durak.finishedPlayerIds.includes(p.id)) return 'Salvo';
      if (view.specific.durak.attackerId === p.id) return 'Attacca';
      if (view.specific.durak.defenderId === p.id) {
        return view.specific.durak.defenderTaking ? 'Raccoglie' : 'Difende';
      }
    }
    if (view.gameType === 'bisca' && bisca?.dealerId === p.id) {
      return 'Mazziere';
    }
    if (view.currentTurnPlayerId === p.id) {
      if (p.id === myPlayerId) {
        return view.phase === 'bidding' ? 'Dichiara' : 'Tocca a te';
      }
      return view.phase === 'bidding' ? 'Dichiara' : 'Turno';
    }
    return null;
  };

  const handleTapHandCard = (card: Card) => {
    if (!playableSet.has(card.id)) return;

    // Bisca: when playing Asso di Denari in a normal (visible) round, ask on the spot: MAX or ZERO!
    if (view.gameType === 'bisca' && isAssoDiDenari(card) && !isBlindBiscaRound) {
      setPendingBiscaAssoCardId((prev) => (prev === card.id ? null : card.id));
      return;
    }

    if (
      view.gameType === 'durak' &&
      view.specific.durak &&
      view.specific.durak.defenderId === myPlayerId
    ) {
      const targets = view.specific.durak.defendableAttackIndices[card.id] ?? [];
      if (targets.length > 1) {
        setSelectedDefenseCardId((prev) => (prev === card.id ? null : card.id));
        return;
      }
      if (targets.length === 1) {
        onSendAction({ type: 'PLAY_CARD', cardId: card.id, targetAttackIndex: targets[0] });
        setSelectedDefenseCardId(null);
        return;
      }
    }

    onSendAction({ type: 'PLAY_CARD', cardId: card.id });
  };

  const handleConfirmBiscaAsso = (value: BiscaAssoDenariRule) => {
    if (view.phase === 'choosing_asso') {
      onSendAction({ type: 'BISCA_CHOOSE_ASSO', value });
      return;
    }
    if (pendingBiscaAssoCardId) {
      onSendAction({ type: 'PLAY_CARD', cardId: pendingBiscaAssoCardId, assoValue: value });
      setPendingBiscaAssoCardId(null);
    }
  };

  const handleDurakTargetAttack = (pairIdx: number) => {
    if (!selectedDefenseCardId || !view.specific.durak) return;
    const validTargets =
      view.specific.durak.defendableAttackIndices[selectedDefenseCardId] ?? [];
    if (!validTargets.includes(pairIdx)) return;
    onSendAction({
      type: 'PLAY_CARD',
      cardId: selectedDefenseCardId,
      targetAttackIndex: pairIdx,
    });
    setSelectedDefenseCardId(null);
  };

  const handCount = displayedHand.length;
  const isCompactHand = isShortHeight || handCount >= 7 || width < 350;
  const handCardSize = isCompactHand ? 'sm' : 'md';
  const trickCards = view.specific.tableCards ?? [];
  const trickRows = useMemo(
    () => chunkTrickCards(trickCards, isLandscape),
    [trickCards, isLandscape]
  );
  const centerCardSize =
    trickCards.length >= 6
      ? 'xs'
      : isShortHeight || trickCards.length >= 4 || width < 360
        ? 'sm'
        : 'md';
  const useFanLayout = !isLandscape && handCount <= 6;

  const isTrickGame =
    view.gameType === 'briscola' ||
    view.gameType === 'briscola5' ||
    view.gameType === 'tressette' ||
    view.gameType === 'bisca';

  const showBiscaAssoPicker =
    Boolean(pendingBiscaAssoCardId) ||
    (view.gameType === 'bisca' &&
      view.phase === 'choosing_asso' &&
      bisca?.pendingAssoChoicePlayerId === myPlayerId);

  const isManyOpponents = opponents.length >= 5;

  return (
    <View style={styles.root}>
      {/* Full-bleed Emerald Felt Surface inside a slim Walnut rail */}
      <View style={styles.feltShell}>
        <FeltBackground />

        {/* Floating Translucent Top HUD */}
        <View style={[styles.hudBar, isShortHeight && styles.hudBarCompact]}>
          <View style={styles.hudLeft}>
            <Pressable
              onPress={isHost ? onReturnLobby : onLeave}
              style={styles.hudCircleBtn}
              hitSlop={6}
            >
              <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
            </Pressable>

            <View style={styles.gameBadgePill}>
              <Text style={styles.gameBadgeTitle} numberOfLines={1}>
                {gameMeta.shortTitle}
              </Text>
              <View style={styles.hudDot} />
              <Text style={styles.gameBadgeRound} numberOfLines={1}>
                Mano {view.roundNumber}
              </Text>
            </View>

            {view.gameType === 'bisca' && (
              <View style={styles.suitHierarchyChip}>
                <Text style={styles.suitHierarchyText}>♦&gt;♠&gt;♥&gt;♣</Text>
              </View>
            )}
          </View>

          <View style={styles.hudRight}>
            <Pressable onPress={onToggleMute} style={styles.hudCircleBtn}>
              <Ionicons
                name={soundMuted ? 'volume-mute' : 'volume-high'}
                size={16}
                color={soundMuted ? COLORS.textMuted : COLORS.goldBright}
              />
            </Pressable>

            <Pressable onPress={() => setRulesOpen(true)} style={styles.hudCircleBtn}>
              <Ionicons name="help" size={16} color={COLORS.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* ALL Opponents cleanly arranged in Top Bar (wraps into 2 balanced compact rows for 6-8 players!) */}
        <View
          style={[
            styles.topOpponentsRow,
            isManyOpponents && styles.topOpponentsRowMulti,
          ]}
        >
          {opponents.map((opp) => (
            <PlayerSeat
              key={opp.id}
              player={opp}
              isTeammate={opp.id === teammateId}
              isCurrentTurn={view.currentTurnPlayerId === opp.id}
              isThinking={view.thinkingBotId === opp.id}
              eliminated={Boolean(bisca?.eliminatedPlayerIds.includes(opp.id))}
              roleBadge={getPlayerRoleBadge(opp)}
              cardCount={view.handCounts[opp.id]}
              livesCount={view.gameType === 'bisca' ? bisca?.lives[opp.id] : undefined}
              statusText={getPlayerStatusText(opp)}
              blindCard={
                isBlindBiscaRound ? bisca?.blindVisibleOpponentCards[opp.id] ?? null : null
              }
              videoStream={remoteStreams[opp.id]}
              layout={opponents.length === 1 ? 'horizontal' : 'top-compact'}
              dense={opponents.length >= 4}
              ultraDense={isManyOpponents}
            />
          ))}
        </View>

        {/* Full-Width Open Center Play Arena */}
        <View style={styles.centerArena}>
          {/* Briscola a 5 Called Card & Trump Status Banner */}
          {view.gameType === 'briscola5' && briscola5?.calledCard && (
            <View style={styles.b5InfoStrip}>
              <View style={styles.b5CallPill}>
                <SuitSymbol suit={briscola5.calledCard.suit as ItalianSuit} size={15} />
                <Text style={styles.b5CallText}>
                  Compagno: {getCardFullNameIT(briscola5.calledCard)} · {briscola5.highestBid}
                </Text>
              </View>

              {view.trumpSuit ? (
                <View style={styles.b5TrumpPill}>
                  <SuitSymbol suit={view.trumpSuit as ItalianSuit} size={14} />
                  <Text style={styles.b5TrumpText}>
                    Briscola: {SUIT_NAMES_IT[view.trumpSuit as ItalianSuit]}
                  </Text>
                </View>
              ) : (
                <View style={styles.b5NoTrumpPill}>
                  <Text style={styles.b5NoTrumpText}>1° giro senza briscola</Text>
                </View>
              )}

              {briscola5.partnerId === myPlayerId &&
                !briscola5.partnerRevealed &&
                !briscola5.isSoloCall && (
                  <View style={styles.b5SecretBadge}>
                    <Ionicons name="eye-off-outline" size={12} color="#041C29" />
                    <Text style={styles.b5SecretText}>Sei il Socio segreto</Text>
                  </View>
                )}
            </View>
          )}

          {/* Classic Italian Deck + Sideways Tucked Briscola */}
          {view.gameType !== 'briscola5' &&
            (view.deckCount > 0 || view.trumpCard || view.trumpSuit) && (
              <View style={styles.deckBar}>
                {view.deckCount > 0 && view.trumpCard ? (
                  <View style={styles.deckWithTrump}>
                    <View style={styles.trumpUnderneath}>
                      <PlayingCard
                        card={view.trumpCard}
                        size="xs"
                        specialBadge={getSpecialBadge(view.trumpCard)}
                        rotated
                      />
                    </View>
                    <View style={styles.deckStackFront}>
                      <PlayingCard faceDown size="xs" />
                      <View style={styles.deckCountBadge}>
                        <Text style={styles.deckCountText}>{view.deckCount}</Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={styles.deckSimpleRow}>
                    {view.deckCount > 0 && (
                      <View style={styles.deckStackFront}>
                        <PlayingCard faceDown size="xs" />
                        <View style={styles.deckCountBadge}>
                          <Text style={styles.deckCountText}>{view.deckCount}</Text>
                        </View>
                      </View>
                    )}

                    {view.trumpCard ? (
                      <View style={styles.trumpSoloWrap}>
                        <PlayingCard
                          card={view.trumpCard}
                          size="xs"
                          specialBadge={getSpecialBadge(view.trumpCard)}
                          highlighted
                        />
                        <Text style={styles.trumpCaption}>Briscola</Text>
                      </View>
                    ) : view.trumpSuit ? (
                      <View style={styles.trumpSuitChip}>
                        <SuitSymbol suit={view.trumpSuit as ItalianSuit} size={16} />
                        <Text style={styles.trumpSuitChipLabel}>
                          Briscola: {SUIT_NAMES_IT[view.trumpSuit as ItalianSuit] ?? view.trumpSuit}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}

                {view.specific.removedCard && (
                  <View style={styles.removedChip}>
                    <Text style={styles.removedChipText}>
                      Tolto: {getCardFullNameIT(view.specific.removedCard)}
                    </Text>
                  </View>
                )}

                {view.gameType === 'durak' && (view.specific.durak?.discardCount ?? 0) > 0 && (
                  <View style={styles.discardChip}>
                    <Text style={styles.discardText}>
                      Bito · {view.specific.durak?.discardCount}
                    </Text>
                  </View>
                )}
              </View>
            )}

          {/* Trick-taking Games — Organized Horizontal/Grid Rows */}
          {isTrickGame && (
            <View style={styles.trickContainer}>
              {(() => {
                const singlePlayableCard =
                  view.phase === 'playing' &&
                  isMyTurn &&
                  view.playableCardIds.length === 1
                    ? view.myHand.find((c) => c.id === view.playableCardIds[0]) ?? null
                    : null;
                const canTapPromptToPlay = Boolean(singlePlayableCard);

                if (trickCards.length === 0) {
                  const promptText =
                    view.phase === 'bidding'
                      ? view.gameType === 'briscola5'
                        ? briscola5 && briscola5.highestBid > 0
                          ? `Asta attuale: ${briscola5.highestBid} (${room.players.find((p) => p.id === briscola5.highestBidderId)?.nickname ?? ''})`
                          : 'Asta in corso · apertura minima 61'
                        : isBlindBiscaRound
                          ? 'Mano al buio: guarda le carte in alto e dichiara!'
                          : 'Dichiarazioni in corso...'
                      : view.phase === 'calling_card'
                        ? isMyTurn
                          ? 'Scegli qui sotto la carta del Compagno'
                          : `${room.players.find((p) => p.id === briscola5?.callerId)?.nickname ?? 'Il chiamante'} sceglie il Compagno...`
                        : view.phase === 'choosing_trump'
                          ? isMyTurn
                            ? '1° giro finito! Scegli il seme di Briscola'
                            : `${room.players.find((p) => p.id === briscola5?.callerId)?.nickname ?? 'Il chiamante'} sta scegliendo la Briscola...`
                          : isMyTurn
                            ? isBlindBiscaRound
                              ? 'Tocca la tua carta (o qui) per scoprirla e giocare'
                              : 'Tocca una carta per giocarla'
                            : 'In attesa della giocata...';

                  if (canTapPromptToPlay && singlePlayableCard) {
                    return (
                      <Pressable
                        onPress={() => handleTapHandCard(singlePlayableCard)}
                        style={[styles.emptyFeltPrompt, styles.emptyFeltPromptAction]}
                        accessibilityRole="button"
                      >
                        <Text style={[styles.emptyFeltText, styles.emptyFeltTextAction]}>
                          {promptText}
                        </Text>
                      </Pressable>
                    );
                  }

                  return (
                    <View style={styles.emptyFeltPrompt}>
                      <Text style={styles.emptyFeltText}>{promptText}</Text>
                    </View>
                  );
                }

                return (
                  <View style={styles.trickRowsStack}>
                    {trickRows.map((row, rowIdx) => (
                      <View key={`row-${rowIdx}`} style={styles.trickRow}>
                        {row.map((tc, colIdx) => {
                          const globalIdx = rowIdx * 3 + colIdx;
                          const p = room.players.find((pl) => pl.id === tc.playerId);
                          const tilt = TRICK_TILTS[globalIdx % TRICK_TILTS.length];
                          const isMine = tc.playerId === myPlayerId;
                          const isMate = tc.playerId === teammateId;
                          const isTrickWinner =
                            view.phase === 'trick_resolve' &&
                            view.specific.pendingTrickWinnerId === tc.playerId;
                          return (
                            <View key={tc.card.id} style={styles.trickSlot}>
                              <View style={{ transform: [{ rotate: tilt }] }}>
                                <PlayingCard
                                  card={tc.card}
                                  size={centerCardSize}
                                  highlighted={isTrickWinner}
                                  teammateHighlight={isMate && !isTrickWinner}
                                  specialBadge={getSpecialBadge(tc.card, true)}
                                />
                              </View>
                              <View
                                style={[
                                  styles.trickOwnerPill,
                                  isMine && styles.trickOwnerPillMe,
                                  isMate && styles.trickOwnerPillMate,
                                  isTrickWinner && styles.trickOwnerPillWinner,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.trickOwnerText,
                                    isMine && { color: COLORS.goldBright },
                                    isMate && { color: '#7DD3FC' },
                                    isTrickWinner && { color: '#042214' },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {isTrickWinner
                                    ? `${isMine ? 'Tu' : p?.nickname ?? ''} · Vince!`
                                    : isMine
                                      ? 'Tu'
                                      : isMate
                                        ? `${p?.nickname ?? ''} · Comp.`
                                        : p?.nickname ?? ''}
                                </Text>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    ))}

                    {isBlindBiscaRound && singlePlayableCard && (
                      <Pressable
                        onPress={() => handleTapHandCard(singlePlayableCard)}
                        style={[styles.emptyFeltPrompt, styles.emptyFeltPromptAction]}
                        accessibilityRole="button"
                      >
                        <Text style={[styles.emptyFeltText, styles.emptyFeltTextAction]}>
                          Tocca la tua carta (o qui) per scoprirla e giocare
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })()}
            </View>
          )}

          {/* 2p Tressette revealed drawn cards */}
          {view.gameType === 'tressette' &&
            view.specific.tressetteLastDrawn &&
            view.specific.tressetteLastDrawn.length > 0 && (
              <View style={styles.tressetteDrawnBar}>
                <Text style={styles.tressetteDrawnLabel}>Pescate:</Text>
                {view.specific.tressetteLastDrawn.map((d) => {
                  const pl = room.players.find((x) => x.id === d.playerId);
                  return (
                    <View key={d.card.id} style={styles.drawnMiniItem}>
                      <PlayingCard card={d.card} size="xs" />
                      <Text style={styles.drawnMiniName} numberOfLines={1}>
                        {pl?.nickname}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

          {/* Scopa / Scopone Open Table + Live Play Showcase + Ultima Giocata */}
          {view.gameType === 'scopa' && (() => {
            const activePlay = view.specific.scopaActivePlay;
            const activeCapturedIds = new Set(
              activePlay && !activePlay.isDrop ? activePlay.capturedCards.map((c) => c.id) : []
            );
            const activeActorName = activePlay
              ? activePlay.playerId === myPlayerId
                ? 'Tu'
                : room.players.find((p) => p.id === activePlay.playerId)?.nickname ?? ''
              : '';

            const getScopaShowcaseBadge = (c: Card, isPlayedCard: boolean): CardSpecialBadge => {
              if (isPlayedCard && c.rank === 1) return 'asso';
              if (c.suit === 'denari' && c.rank === 7) return 'settebello';
              if (c.suit === 'denari' && c.rank === 10) return 'rebello';
              if (c.suit === 'denari') return 'denari-glow';
              return null;
            };

            return (
              <View style={styles.scopaArenaWrap}>
                {/* Compact "Ultima giocata" pill updated every turn */}
                {view.specific.lastScopaMoveSummary && (
                  <View style={styles.scopaLastMovePill}>
                    <Text style={styles.scopaLastMoveLabel}>Ultima giocata:</Text>
                    <Text style={styles.scopaLastMoveText} numberOfLines={2}>
                      {view.specific.lastScopaMoveSummary}
                    </Text>
                  </View>
                )}

                {/* Visible Play Showcase during trick_resolve (~1.15-1.4s) so bot & human moves are crystal clear */}
                {activePlay && (
                  <Animated.View
                    entering={ZoomIn.duration(180)}
                    exiting={FadeOut.duration(180)}
                    pointerEvents="none"
                    style={[
                      styles.scopaShowcaseCard,
                      (activePlay.playedCard.rank === 1 ||
                        activePlay.denariCapturedCount > 0 ||
                        activePlay.isScopa) &&
                        styles.scopaShowcaseCardGold,
                    ]}
                  >
                    <View style={styles.scopaShowcaseHeader}>
                      <Text style={styles.scopaShowcaseActor} numberOfLines={1}>
                        {activeActorName}{' '}
                        {activePlay.isDrop
                          ? 'cala'
                          : activePlay.isSelfAce
                            ? 'prende se stesso'
                            : 'prende'}
                      </Text>

                      <View style={styles.scopaShowcaseTagsRow}>
                        {activePlay.playedCard.rank === 1 && (
                          <View style={[styles.scopaHighlightTag, styles.scopaHighlightTagAmber]}>
                            <Text style={styles.scopaHighlightTagTextDark}>ASSO!</Text>
                          </View>
                        )}
                        {!activePlay.isDrop && activePlay.capturedSettebello && (
                          <View style={[styles.scopaHighlightTag, styles.scopaHighlightTagGold]}>
                            <Text style={styles.scopaHighlightTagTextDark}>Settebello!</Text>
                          </View>
                        )}
                        {!activePlay.isDrop && activePlay.capturedReBello && (
                          <View style={[styles.scopaHighlightTag, styles.scopaHighlightTagGold]}>
                            <Text style={styles.scopaHighlightTagTextDark}>Re Bello!</Text>
                          </View>
                        )}
                        {!activePlay.isDrop && activePlay.denariCapturedCount > 0 && (
                          <View style={[styles.scopaHighlightTag, styles.scopaHighlightTagGoldSoft]}>
                            <Text style={styles.scopaHighlightTagTextGold}>
                              +{activePlay.denariCapturedCount} Denari
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View style={styles.scopaShowcaseCardsRow}>
                      <PlayingCard
                        card={activePlay.playedCard}
                        size="sm"
                        highlighted={!activePlay.isDrop && activePlay.playedCard.suit !== 'denari' && activePlay.playedCard.rank !== 1}
                        specialBadge={getScopaShowcaseBadge(activePlay.playedCard, true)}
                      />

                      {!activePlay.isDrop && activePlay.capturedCards.length > 0 && (
                        <>
                          <Ionicons name="arrow-forward" size={16} color={COLORS.goldBright} />
                          <View style={styles.scopaShowcaseCapturedRow}>
                            {activePlay.capturedCards.map((c) => (
                              <PlayingCard
                                key={c.id}
                                card={c}
                                size="xs"
                                highlighted={c.suit !== 'denari'}
                                specialBadge={getScopaShowcaseBadge(c, false)}
                              />
                            ))}
                          </View>
                        </>
                      )}
                    </View>
                  </Animated.View>
                )}

                <View style={styles.scopaGrid}>
                  {(view.specific.scopaTableCards?.length ?? 0) === 0 ? (
                    !activePlay && (
                      <View style={styles.emptyFeltPrompt}>
                        <Text style={styles.emptyFeltText}>Tavolo libero · cala una carta</Text>
                      </View>
                    )
                  ) : (
                    view.specific.scopaTableCards?.map((card) => {
                      const beingCaptured = activeCapturedIds.has(card.id);
                      const cardBadge: CardSpecialBadge = beingCaptured
                        ? card.suit === 'denari' && card.rank === 7
                          ? 'settebello'
                          : card.suit === 'denari' && card.rank === 10
                            ? 'rebello'
                            : card.suit === 'denari'
                              ? 'denari-glow'
                              : null
                        : getSpecialBadge(card, true);
                      return (
                        <PlayingCard
                          key={card.id}
                          card={card}
                          size="sm"
                          highlighted={beingCaptured && card.suit !== 'denari'}
                          specialBadge={cardBadge}
                        />
                      );
                    })
                  )}
                </View>
              </View>
            );
          })()}

          {/* Durak Attack/Defense Pairs (Carte Trevisane!) */}
          {view.gameType === 'durak' && view.specific.durak && (
            <View style={styles.durakArena}>
              {view.specific.durak.boutPairs.length === 0 ? (
                <View style={styles.emptyFeltPrompt}>
                  <Text style={styles.emptyFeltText}>
                    {view.specific.durak.attackerId === myPlayerId
                      ? 'Tocca una carta per attaccare'
                      : `Attacco di ${room.players.find((p) => p.id === view.specific.durak?.attackerId)?.nickname ?? ''}...`}
                  </Text>
                </View>
              ) : (
                <View style={styles.durakPairsGrid}>
                  {view.specific.durak.boutPairs.map((pair, idx) => {
                    const isTargetable =
                      selectedDefenseCardId !== null &&
                      (view.specific.durak?.defendableAttackIndices[
                        selectedDefenseCardId
                      ]?.includes(idx) ??
                        false);
                    return (
                      <Pressable
                        key={pair.attack.id}
                        onPress={() => handleDurakTargetAttack(idx)}
                        disabled={!isTargetable}
                        style={styles.durakPairSlot}
                      >
                        <PlayingCard
                          card={pair.attack}
                          size="sm"
                          highlighted={isTargetable}
                        />
                        {pair.defense && (
                          <View style={styles.durakDefenseOverlay}>
                            <PlayingCard card={pair.defense} size="sm" />
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {(view.specific.durak.canTake || view.specific.durak.canPassBito) && (
                <View style={styles.durakActionsRow}>
                  {view.specific.durak.canTake && (
                    <Pressable
                      style={styles.durakTakeBtn}
                      onPress={() => onSendAction({ type: 'DURAK_TAKE' })}
                    >
                      <Ionicons name="hand-left-outline" size={15} color="#FFF" />
                      <Text style={styles.durakTakeText}>Prendi</Text>
                    </Pressable>
                  )}
                  {view.specific.durak.canPassBito && (
                    <Pressable
                      style={styles.durakBitoBtn}
                      onPress={() => onSendAction({ type: 'DURAK_PASS' })}
                    >
                      <Ionicons name="checkmark-done" size={15} color="#1A1405" />
                      <Text style={styles.durakBitoText}>
                        {view.specific.durak.defenderTaking ? 'Conferma' : 'Bito'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          )}

          {/* Scopa Celebration Overlay */}
          {scopaBanner && (
            <Animated.View
              entering={ZoomIn.springify()}
              exiting={FadeOut.duration(220)}
              pointerEvents="none"
              style={styles.scopaBanner}
            >
              <Ionicons name="sparkles" size={18} color="#1A1405" />
              <Text style={styles.scopaBannerText}>{scopaBanner}</Text>
            </Animated.View>
          )}
        </View>

        {/* BISCA — Live On-The-Spot Asso di Denari Choice (MAX vs ZERO) */}
        {showBiscaAssoPicker && (
          <View style={styles.assoChoicePanel}>
            <Text style={styles.auctionTitle}>
              Asso di Denari! Quanto vuoi che valga ora?
            </Text>
            <View style={styles.assoChoiceRow}>
              <Pressable
                onPress={() => handleConfirmBiscaAsso('highest')}
                style={styles.assoMaxBtn}
              >
                <Text style={styles.assoMaxBtnText}>Prende tutto (MAX)</Text>
              </Pressable>
              <Pressable
                onPress={() => handleConfirmBiscaAsso('lowest')}
                style={styles.assoZeroBtn}
              >
                <Text style={styles.assoZeroBtnText}>Vale zero (MIN)</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* BRISCOLA A 5 — Floating Voice + Touch Auction Panel */}
        {isMyBriscola5AuctionTurn && briscola5 && (
          <View style={styles.auctionPanel}>
            <View style={styles.auctionHeader}>
              <Text style={styles.auctionTitle}>
                Asta · min {briscola5.minNextBid}
              </Text>
              {audioEnabled ? (
                <View style={styles.voiceLiveChip}>
                  <Ionicons
                    name="mic"
                    size={12}
                    color={voiceAuction.listening ? '#042214' : COLORS.goldBright}
                  />
                  <Text
                    style={[
                      styles.voiceLiveText,
                      voiceAuction.listening && { color: '#042214' },
                    ]}
                    numberOfLines={1}
                  >
                    {voiceAuction.listening
                      ? 'Di’ un numero o "Passo"'
                      : 'Voce pronta'}
                  </Text>
                </View>
              ) : (
                <Pressable onPress={onToggleAudio} style={styles.voiceOffChip}>
                  <Ionicons name="mic-outline" size={12} color={COLORS.goldBright} />
                  <Text style={styles.voiceOffText}>Attiva voce</Text>
                </Pressable>
              )}
            </View>

            {(voiceAuction.feedback || voiceAuction.transcript) && (
              <Text
                style={[
                  styles.voiceTranscriptText,
                  voiceAuction.feedbackIsError && { color: '#FCA5A5' },
                ]}
                numberOfLines={1}
              >
                {voiceAuction.feedback
                  ? voiceAuction.feedback
                  : `Rilevato: "${voiceAuction.transcript}"`}
              </Text>
            )}

            <View style={styles.auctionControlsRow}>
              <Pressable
                onPress={() =>
                  setDraftBid((v) => Math.max(briscola5.minNextBid, v - 1))
                }
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={18} color={COLORS.textPrimary} />
              </Pressable>

              <View style={styles.bidValueBox}>
                <Text style={styles.bidValueNumber}>{draftBid}</Text>
              </View>

              <Pressable
                onPress={() => setDraftBid((v) => Math.min(120, v + 1))}
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={18} color={COLORS.textPrimary} />
              </Pressable>

              <Pressable
                onPress={() => setDraftBid((v) => Math.min(120, v + 5))}
                style={styles.quickBumpBtn}
              >
                <Text style={styles.quickBumpText}>+5</Text>
              </Pressable>

              <Pressable
                onPress={() => onSendAction({ type: 'BRISCOLA5_BID', bid: draftBid })}
                style={styles.auctionBidCta}
              >
                <Text style={styles.auctionBidCtaText}>Chiama {draftBid}</Text>
              </Pressable>

              {briscola5.canPass && (
                <Pressable
                  onPress={() => onSendAction({ type: 'BRISCOLA5_PASS' })}
                  style={styles.auctionPassBtn}
                >
                  <Text style={styles.auctionPassText}>Passo</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* BRISCOLA A 5 — Phase 2: Choose Partner Card (BEFORE Trick 1!) */}
        {view.gameType === 'briscola5' &&
          view.phase === 'calling_card' &&
          isMyTurn && (
            <View style={styles.callCardPanel}>
              <View style={styles.callHeader}>
                <Text style={styles.auctionTitle}>
                  Chi è il tuo Compagno? (Briscola dopo il 1° giro)
                </Text>
                {myHandIdSet.has(`${callSuit}-${callRank}`) && (
                  <Text style={styles.soloWarnText}>In mano (solo)</Text>
                )}
              </View>

              <View style={styles.suitPickRow}>
                {DISPLAY_SUITS.map((s) => {
                  const active = callSuit === s;
                  return (
                    <Pressable
                      key={s}
                      onPress={() => setCallSuit(s)}
                      style={[styles.suitPickBtn, active && styles.suitPickBtnActive]}
                    >
                      <SuitSymbol suit={s} size={15} />
                      <Text
                        style={[
                          styles.suitPickText,
                          active && { color: COLORS.goldBright },
                        ]}
                      >
                        {SUIT_NAMES_IT[s]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.rankPickRow}
              >
                {CALL_RANKS.map((item) => {
                  const active = callRank === item.rank;
                  const owned = myHandIdSet.has(`${callSuit}-${item.rank}`);
                  return (
                    <Pressable
                      key={item.rank}
                      onPress={() => setCallRank(item.rank)}
                      style={[
                        styles.rankPickBtn,
                        active && styles.rankPickBtnActive,
                        owned && !active && styles.rankPickBtnOwned,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rankPickText,
                          active && { color: '#1A1405' },
                          owned && !active && { color: COLORS.textMuted },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                onPress={() =>
                  onSendAction({
                    type: 'BRISCOLA5_CALL',
                    suit: callSuit,
                    rank: callRank,
                  })
                }
                style={styles.confirmCallBtn}
              >
                <Text style={styles.confirmCallBtnText}>
                  Chiama{' '}
                  {getCardFullNameIT({
                    id: `${callSuit}-${callRank}`,
                    suit: callSuit,
                    rank: callRank,
                    deck: 'italian40',
                  })}
                </Text>
              </Pressable>
            </View>
          )}

        {/* BRISCOLA A 5 — Phase 4: Choose Briscola Suit AFTER Trick 1! */}
        {view.gameType === 'briscola5' &&
          view.phase === 'choosing_trump' &&
          isMyTurn && (
            <View style={styles.callCardPanel}>
              <Text style={styles.auctionTitle}>
                1° giro completato! Scegli il seme di Briscola:
              </Text>
              <View style={styles.suitPickRow}>
                {ITALIAN_SUITS.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() =>
                      onSendAction({ type: 'BRISCOLA5_CHOOSE_TRUMP', suit: s })
                    }
                    style={[styles.suitPickBtn, styles.suitPickBtnGold]}
                  >
                    <SuitSymbol suit={s} size={18} />
                    <Text style={[styles.suitPickText, { color: COLORS.goldBright }]}>
                      {SUIT_NAMES_IT[s]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

        {/* Floating Bisca Bidding Strip */}
        {view.gameType === 'bisca' &&
          view.phase === 'bidding' &&
          isMyTurn &&
          bisca && (
            <View style={styles.biscaBidStrip}>
              <View style={styles.biscaBidHeader}>
                <Text style={styles.biscaBidTitle}>
                  {isBlindBiscaRound
                    ? 'Mano al buio: quante prese fai? (0 o 1)'
                    : 'Quante prese dichiari?'}
                </Text>
                {bisca.forbiddenBid !== null && (
                  <Text style={styles.biscaBidHookNote}>
                    Vietato: {bisca.forbiddenBid}
                  </Text>
                )}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.biscaBidRow}
              >
                {Array.from(
                  { length: bisca.cardsThisRound + 1 },
                  (_, n) => {
                    const forbidden = bisca.forbiddenBid === n;
                    return (
                      <Pressable
                        key={n}
                        disabled={forbidden}
                        onPress={() => onSendAction({ type: 'BISCA_BID', bid: n })}
                        style={[
                          styles.bidNumberBtn,
                          forbidden && styles.bidNumberForbidden,
                        ]}
                      >
                        <Text
                          style={[
                            styles.bidNumberText,
                            forbidden && styles.bidNumberTextForbidden,
                          ]}
                        >
                          {n}
                        </Text>
                      </Pressable>
                    );
                  }
                )}
              </ScrollView>
            </View>
          )}

        {/* Ticker + Hand Sort Controls Row */}
        <View style={styles.tickerSortRow}>
          <View
            style={[
              styles.tickerPill,
              isMyTurn && styles.tickerPillActive,
              lastActorIsTeammate && styles.tickerPillMate,
            ]}
          >
            {lastActorIsTeammate && (
              <Text style={styles.tickerMateTag}>COMPAGNO · </Text>
            )}
            <Text style={styles.tickerText} numberOfLines={2}>
              {selectedDefenseCardId
                ? 'Tocca la carta evidenziata sul tavolo da battere'
                : view.lastActionText}
            </Text>
          </View>

          {handCount > 1 && !isBlindBiscaRound && (
            <View style={styles.sortGroup}>
              <Pressable
                onPress={() => setSortMode((m) => (m === 'suit' ? 'none' : 'suit'))}
                style={[styles.sortPill, sortMode === 'suit' && styles.sortPillActive]}
              >
                <Text
                  style={[
                    styles.sortPillText,
                    sortMode === 'suit' && styles.sortPillTextActive,
                  ]}
                >
                  Seme
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setSortMode((m) => (m === 'rank' ? 'none' : 'rank'))}
                style={[styles.sortPill, sortMode === 'rank' && styles.sortPillActive]}
              >
                <Text
                  style={[
                    styles.sortPillText,
                    sortMode === 'rank' && styles.sortPillTextActive,
                  ]}
                >
                  N°
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Tactile Player Hand Directly Over the Emerald Felt */}
        <View style={[styles.handDock, isLandscape && styles.handDockLandscape]}>
          {isLandscape && me && (
            <View style={styles.landscapeMeCol}>
              <PlayerSeat
                player={me}
                isMe
                isCurrentTurn={isMyTurn}
                eliminated={Boolean(bisca?.eliminatedPlayerIds.includes(me.id))}
                livesCount={view.gameType === 'bisca' ? bisca?.lives[me.id] : undefined}
                roleBadge={getPlayerRoleBadge(me)}
                statusText={getPlayerStatusText(me)}
                videoStream={localStream}
                layout="horizontal"
              />
            </View>
          )}

          {useFanLayout ? (
            <View style={styles.fanRow}>
              {displayedHand.map((card, idx) => {
                const isPlayable = playableSet.has(card.id);
                const isSelected =
                  selectedDefenseCardId === card.id || pendingBiscaAssoCardId === card.id;
                const shouldDim =
                  view.phase === 'playing' &&
                  view.playableCardIds.length > 0 &&
                  !isPlayable;
                const mid = (handCount - 1) / 2;
                const offset = idx - mid;
                const angle = handCount <= 1 ? 0 : offset * (handCount <= 3 ? 4 : 3);
                const arcY = Math.abs(offset) * Math.abs(offset) * 1.6 - (isPlayable ? 5 : 0);
                const overlap = handCount >= 5 ? -10 : handCount === 4 ? -4 : 6;

                return (
                  <View
                    key={card.id}
                    style={{
                      marginLeft: idx === 0 ? 0 : overlap,
                      transform: [{ rotate: `${angle}deg` }, { translateY: arcY }],
                      zIndex: isSelected ? 20 : idx + 1,
                    }}
                  >
                    <PlayingCard
                      card={card}
                      faceDown={isBlindBiscaRound}
                      size={handCardSize}
                      playable={isPlayable}
                      selected={isSelected}
                      dimmed={shouldDim}
                      specialBadge={isBlindBiscaRound ? null : getSpecialBadge(card, false)}
                      enterDelayMs={idx * 24}
                      onPress={isPlayable ? () => handleTapHandCard(card) : undefined}
                    />
                  </View>
                );
              })}
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.handScroll}
            >
              {displayedHand.map((card, idx) => {
                const isPlayable = playableSet.has(card.id);
                const isSelected =
                  selectedDefenseCardId === card.id || pendingBiscaAssoCardId === card.id;
                const shouldDim =
                  view.phase === 'playing' &&
                  view.playableCardIds.length > 0 &&
                  !isPlayable;
                return (
                  <View
                    key={card.id}
                    style={{
                      marginLeft: idx === 0 ? 0 : handCount > 7 ? -8 : 4,
                      transform: [{ translateY: isPlayable ? -5 : 0 }],
                    }}
                  >
                    <PlayingCard
                      card={card}
                      faceDown={isBlindBiscaRound}
                      size={handCardSize}
                      playable={isPlayable}
                      selected={isSelected}
                      dimmed={shouldDim}
                      specialBadge={isBlindBiscaRound ? null : getSpecialBadge(card, false)}
                      enterDelayMs={idx * 18}
                      onPress={isPlayable ? () => handleTapHandCard(card) : undefined}
                    />
                  </View>
                );
              })}
            </ScrollView>
          )}

          {isLandscape && (
            <View style={styles.mediaGroupCol}>
              <Pressable
                onPress={onToggleAudio}
                style={[styles.mediaCircleSm, audioEnabled && styles.mediaCircleOn]}
              >
                <Ionicons
                  name={audioEnabled ? 'mic' : 'mic-off'}
                  size={17}
                  color={audioEnabled ? '#042214' : COLORS.textPrimary}
                />
              </Pressable>
              <Pressable
                onPress={onToggleVideo}
                style={[styles.mediaCircleSm, videoEnabled && styles.mediaCircleOn]}
              >
                <Ionicons
                  name={videoEnabled ? 'videocam' : 'videocam-off'}
                  size={17}
                  color={videoEnabled ? '#042214' : COLORS.textPrimary}
                />
              </Pressable>
            </View>
          )}
        </View>

        {/* Portrait Bottom Floating Local Seat & Mic/Cam Controls */}
        {!isLandscape && (
          <View style={styles.bottomBar}>
            {me ? (
              <PlayerSeat
                player={me}
                isMe
                isCurrentTurn={isMyTurn}
                eliminated={Boolean(bisca?.eliminatedPlayerIds.includes(me.id))}
                livesCount={view.gameType === 'bisca' ? bisca?.lives[me.id] : undefined}
                roleBadge={getPlayerRoleBadge(me)}
                statusText={getPlayerStatusText(me)}
                videoStream={localStream}
                layout="horizontal"
              />
            ) : (
              <View />
            )}

            <View style={styles.mediaGroupRow}>
              <Pressable
                onPress={onToggleAudio}
                style={[styles.mediaCircle, audioEnabled && styles.mediaCircleOn]}
              >
                <Ionicons
                  name={audioEnabled ? 'mic' : 'mic-off'}
                  size={18}
                  color={audioEnabled ? '#042214' : COLORS.textPrimary}
                />
              </Pressable>
              <Pressable
                onPress={onToggleVideo}
                style={[styles.mediaCircle, videoEnabled && styles.mediaCircleOn]}
              >
                <Ionicons
                  name={videoEnabled ? 'videocam' : 'videocam-off'}
                  size={18}
                  color={videoEnabled ? '#042214' : COLORS.textPrimary}
                />
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {view.specific.pendingCaptureChoices && (
        <ScopaCaptureModal
          visible={view.phase === 'choosing_capture'}
          playedCard={view.specific.pendingCaptureChoices.playedCard}
          options={view.specific.pendingCaptureChoices.options}
          deckStyle="trevigiane"
          onSelect={(optionIndex) =>
            onSendAction({ type: 'CHOOSE_CAPTURE', optionIndex })
          }
        />
      )}

      <ScoreboardModal
        visible={view.phase === 'round_over' || view.phase === 'game_over'}
        view={view}
        players={room.players}
        isHost={isHost}
        onNextRound={() => onSendAction({ type: 'NEXT_ROUND' })}
        onRematch={onRematch}
        onReturnLobby={onReturnLobby}
      />

      <RulesModal
        visible={rulesOpen}
        gameType={view.gameType}
        onClose={() => setRulesOpen(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#1E120B',
    padding: 4,
  },
  feltShell: {
    flex: 1,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#4A2F20',
    justifyContent: 'space-between',
  },
  hudBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 4,
    gap: 8,
  },
  hudBarCompact: {
    paddingTop: 6,
    paddingBottom: 2,
  },
  hudLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  hudRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hudCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(6, 22, 15, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    flexShrink: 1,
  },
  gameBadgeTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  hudDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: COLORS.gold,
  },
  gameBadgeRound: {
    color: COLORS.goldBright,
    fontSize: 11,
    fontWeight: '700',
  },
  suitHierarchyChip: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(227, 182, 91, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.45)',
  },
  suitHierarchyText: {
    color: COLORS.goldBright,
    fontSize: 10,
    fontWeight: '900',
  },
  topOpponentsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 8,
    paddingTop: 2,
    paddingBottom: 4,
  },
  topOpponentsRowMulti: {
    flexWrap: 'wrap',
    rowGap: 4,
    columnGap: 4,
    paddingHorizontal: 6,
    paddingBottom: 2,
  },
  centerArena: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 10,
  },
  b5InfoStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  b5CallPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.45)',
  },
  b5CallText: {
    color: COLORS.goldBright,
    fontSize: 11,
    fontWeight: '800',
  },
  b5TrumpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(227, 182, 91, 0.20)',
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  b5TrumpText: {
    color: COLORS.goldBright,
    fontSize: 10.5,
    fontWeight: '900',
  },
  b5NoTrumpPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  b5NoTrumpText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  b5SecretBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: '#38BDF8',
  },
  b5SecretText: {
    color: '#041C29',
    fontSize: 10.5,
    fontWeight: '900',
  },
  deckBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  deckWithTrump: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 28,
    position: 'relative',
  },
  trumpUnderneath: {
    position: 'absolute',
    right: -4,
    zIndex: 1,
  },
  deckStackFront: {
    position: 'relative',
    zIndex: 2,
  },
  deckSimpleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deckCountBadge: {
    position: 'absolute',
    bottom: -6,
    right: -6,
    minWidth: 22,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: COLORS.gold,
    borderWidth: 1.5,
    borderColor: '#1A1405',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckCountText: {
    color: '#1A1405',
    fontSize: 10.5,
    fontWeight: '900',
  },
  trumpSoloWrap: {
    alignItems: 'center',
    gap: 2,
  },
  trumpCaption: {
    color: COLORS.goldBright,
    fontSize: 9.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  trumpSuitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.45)',
  },
  trumpSuitChipLabel: {
    color: COLORS.goldBright,
    fontSize: 11,
    fontWeight: '800',
  },
  removedChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  removedChipText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  discardChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  discardText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  trickContainer: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 112,
  },
  trickRowsStack: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
  },
  trickRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  trickSlot: {
    alignItems: 'center',
    gap: 4,
  },
  trickOwnerPill: {
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  trickOwnerPillMe: {
    borderColor: 'rgba(227, 182, 91, 0.55)',
  },
  trickOwnerPillMate: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(12, 46, 62, 0.88)',
  },
  trickOwnerPillWinner: {
    backgroundColor: COLORS.success,
    borderColor: '#D1FAE5',
  },
  trickOwnerText: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '800',
    maxWidth: 112,
  },
  emptyFeltPrompt: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.44)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  emptyFeltPromptAction: {
    backgroundColor: 'rgba(227, 182, 91, 0.22)',
    borderColor: COLORS.goldBright,
    borderWidth: 1.5,
  },
  emptyFeltText: {
    color: 'rgba(244, 247, 244, 0.85)',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyFeltTextAction: {
    color: COLORS.goldBright,
    fontWeight: '800',
  },
  tressetteDrawnBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(6, 22, 15, 0.65)',
  },
  tressetteDrawnLabel: {
    color: COLORS.goldBright,
    fontSize: 10.5,
    fontWeight: '800',
  },
  drawnMiniItem: {
    alignItems: 'center',
    gap: 2,
  },
  drawnMiniName: {
    color: COLORS.textSecondary,
    fontSize: 9,
    maxWidth: 46,
  },
  scopaArenaWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  scopaLastMovePill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    maxWidth: '96%',
  },
  scopaLastMoveLabel: {
    color: COLORS.goldBright,
    fontSize: 10.5,
    fontWeight: '900',
  },
  scopaLastMoveText: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  scopaShowcaseCard: {
    width: '94%',
    maxWidth: 340,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(6, 22, 15, 0.88)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.20)',
    alignItems: 'center',
    gap: 7,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  scopaShowcaseCardGold: {
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(24, 24, 10, 0.90)',
  },
  scopaShowcaseHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  scopaShowcaseActor: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  scopaShowcaseTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  scopaHighlightTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  scopaHighlightTagAmber: {
    backgroundColor: '#F59E0B',
  },
  scopaHighlightTagGold: {
    backgroundColor: COLORS.goldBright,
  },
  scopaHighlightTagGoldSoft: {
    backgroundColor: 'rgba(227, 182, 91, 0.24)',
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  scopaHighlightTagTextDark: {
    color: '#1A1405',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  scopaHighlightTagTextGold: {
    color: COLORS.goldBright,
    fontSize: 9.5,
    fontWeight: '900',
  },
  scopaShowcaseCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  scopaShowcaseCapturedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    maxWidth: 190,
  },
  scopaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  durakArena: {
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
  durakPairsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  durakPairSlot: {
    position: 'relative',
    paddingRight: 14,
    paddingBottom: 14,
  },
  durakDefenseOverlay: {
    position: 'absolute',
    top: 14,
    left: 14,
    transform: [{ rotate: '7deg' }],
  },
  durakActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  durakTakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.danger,
  },
  durakTakeText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  durakBitoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.gold,
  },
  durakBitoText: {
    color: '#1A1405',
    fontSize: 13,
    fontWeight: '900',
  },
  scopaBanner: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldBright,
    elevation: 10,
  },
  scopaBannerText: {
    color: '#1A1405',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  // Bisca live Asso di Denari choice panel
  assoChoicePanel: {
    marginHorizontal: 12,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(6, 22, 15, 0.94)',
    borderWidth: 1.4,
    borderColor: COLORS.gold,
    gap: 8,
  },
  assoChoiceRow: {
    flexDirection: 'row',
    gap: 8,
  },
  assoMaxBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
  },
  assoMaxBtnText: {
    color: '#1A1405',
    fontSize: 13,
    fontWeight: '900',
  },
  assoZeroBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(224, 85, 85, 0.25)',
    borderWidth: 1.2,
    borderColor: COLORS.danger,
    alignItems: 'center',
  },
  assoZeroBtnText: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '900',
  },
  // Briscola a 5 Auction Panel
  auctionPanel: {
    marginHorizontal: 10,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(6, 22, 15, 0.90)',
    borderWidth: 1.2,
    borderColor: 'rgba(227, 182, 91, 0.55)',
    gap: 7,
  },
  auctionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  auctionTitle: {
    color: COLORS.goldBright,
    fontSize: 12.5,
    fontWeight: '900',
  },
  voiceLiveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.success,
    maxWidth: '64%',
  },
  voiceLiveText: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  voiceOffChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(227, 182, 91, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.45)',
  },
  voiceOffText: {
    color: COLORS.goldBright,
    fontSize: 10.5,
    fontWeight: '800',
  },
  voiceTranscriptText: {
    color: COLORS.success,
    fontSize: 11,
    fontWeight: '700',
  },
  auctionControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 34,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bidValueBox: {
    minWidth: 44,
    height: 36,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(227, 182, 91, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bidValueNumber: {
    color: COLORS.goldBright,
    fontSize: 16,
    fontWeight: '900',
  },
  quickBumpBtn: {
    paddingHorizontal: 8,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBumpText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  auctionBidCta: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  auctionBidCtaText: {
    color: '#1A1405',
    fontSize: 13,
    fontWeight: '900',
  },
  auctionPassBtn: {
    height: 36,
    paddingHorizontal: 11,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(224, 85, 85, 0.20)',
    borderWidth: 1,
    borderColor: 'rgba(224, 85, 85, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  auctionPassText: {
    color: '#FCA5A5',
    fontSize: 12.5,
    fontWeight: '800',
  },
  // Briscola a 5 Call Card & Choose Trump Panel
  callCardPanel: {
    marginHorizontal: 10,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(6, 22, 15, 0.92)',
    borderWidth: 1.2,
    borderColor: 'rgba(227, 182, 91, 0.55)',
    gap: 8,
  },
  callHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  soloWarnText: {
    color: '#FCA5A5',
    fontSize: 10.5,
    fontWeight: '800',
  },
  suitPickRow: {
    flexDirection: 'row',
    gap: 6,
  },
  suitPickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  suitPickBtnActive: {
    backgroundColor: 'rgba(227, 182, 91, 0.20)',
    borderColor: COLORS.gold,
  },
  suitPickBtnGold: {
    backgroundColor: 'rgba(227, 182, 91, 0.18)',
    borderColor: 'rgba(227, 182, 91, 0.55)',
    paddingVertical: 10,
  },
  suitPickText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  rankPickRow: {
    gap: 6,
    paddingVertical: 2,
  },
  rankPickBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  rankPickBtnActive: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.goldBright,
  },
  rankPickBtnOwned: {
    opacity: 0.48,
  },
  rankPickText: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '900',
  },
  confirmCallBtn: {
    backgroundColor: COLORS.gold,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
  },
  confirmCallBtnText: {
    color: '#1A1405',
    fontSize: 13.5,
    fontWeight: '900',
  },
  // Bisca Bidding Strip
  biscaBidStrip: {
    marginHorizontal: 12,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(6, 22, 15, 0.88)',
    borderWidth: 1.2,
    borderColor: 'rgba(227, 182, 91, 0.55)',
    gap: 8,
  },
  biscaBidHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  biscaBidTitle: {
    color: COLORS.goldBright,
    fontSize: 12.5,
    fontWeight: '800',
  },
  biscaBidHookNote: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '800',
  },
  biscaBidRow: {
    gap: 8,
    paddingVertical: 2,
  },
  bidNumberBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bidNumberForbidden: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  bidNumberText: {
    color: '#1A1405',
    fontSize: 16,
    fontWeight: '900',
  },
  bidNumberTextForbidden: {
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  // Ticker + Hand Sort Controls
  tickerSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    gap: 8,
    marginBottom: 2,
  },
  tickerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  tickerPillActive: {
    borderColor: 'rgba(227, 182, 91, 0.45)',
    backgroundColor: 'rgba(13, 39, 27, 0.80)',
  },
  tickerPillMate: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(12, 46, 62, 0.88)',
  },
  tickerMateTag: {
    color: '#7DD3FC',
    fontSize: 10.5,
    fontWeight: '900',
  },
  tickerText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  sortGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  sortPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  sortPillActive: {
    backgroundColor: 'rgba(227, 182, 91, 0.24)',
    borderColor: COLORS.gold,
  },
  sortPillText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  sortPillTextActive: {
    color: COLORS.goldBright,
  },
  handDock: {
    paddingTop: 5,
    paddingBottom: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handDockLandscape: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 8,
    gap: 10,
  },
  landscapeMeCol: {
    justifyContent: 'center',
  },
  fanRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 4,
  },
  handScroll: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 4,
    alignItems: 'flex-end',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 4,
  },
  mediaGroupRow: {
    flexDirection: 'row',
    gap: 8,
  },
  mediaGroupCol: {
    gap: 6,
  },
  mediaCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(6, 22, 15, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaCircleSm: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(6, 22, 15, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaCircleOn: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
});
