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
  Card,
  DeckStyle,
  GameAction,
  GameClientView,
  isAssoDiDenari,
  Player,
  resolveVisualSuit,
  RoomPublicState,
} from '@bisca/shared';
import { GAMES_META } from '../../lib/gameRules';
import { COLORS, RADIUS } from '../../theme/tokens';
import { useResponsiveLayout } from '../../theme/useResponsiveLayout';
import { PlayingCard } from '../cards/PlayingCard';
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

const TRICK_TILTS = ['-4deg', '2.5deg', '-2deg', '3.5deg'];

export const GameTable: React.FC<GameTableProps> = ({
  room,
  view,
  myPlayerId,
  deckStyle,
  onToggleDeckStyle,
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
  const [scopaBanner, setScopaBanner] = useState<string | null>(null);

  const lastSeqRef = useRef<number>(0);
  const prevTurnRef = useRef<string | null>(null);

  const isHost = room.hostId === myPlayerId;
  const gameMeta = GAMES_META[view.gameType];
  const playableSet = useMemo(() => new Set(view.playableCardIds), [view.playableCardIds]);

  useEffect(() => {
    const eff = view.lastEventEffect;
    if (!eff || eff.seq === lastSeqRef.current) return;
    lastSeqRef.current = eff.seq;

    if (eff.type === 'scopa') {
      onScopaFeedback();
      setScopaBanner(eff.message || 'SCOPA!');
      const timer = setTimeout(() => setScopaBanner(null), 2200);
      return () => clearTimeout(timer);
    } else if (eff.type === 'trick_win' || eff.type === 'bito') {
      onCaptureFeedback();
    } else if (eff.type === 'game_over') {
      onScopaFeedback();
    } else if (eff.type === 'card_play' || eff.type === 'bid') {
      onCardPlayFeedback();
    }
  }, [view.lastEventEffect, onCardPlayFeedback, onCaptureFeedback, onScopaFeedback]);

  useEffect(() => {
    if (
      view.currentTurnPlayerId === myPlayerId &&
      prevTurnRef.current !== myPlayerId &&
      (view.phase === 'playing' || view.phase === 'bidding')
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

  const { me, topPlayer, leftPlayer, rightPlayer } = useMemo(() => {
    const ordered = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const myIdx = Math.max(0, ordered.findIndex((p) => p.id === myPlayerId));
    const rotated = ordered.map((_, offset) => ordered[(myIdx + offset) % ordered.length]);
    const local = rotated[0];
    if (rotated.length === 2) {
      return { me: local, topPlayer: rotated[1], leftPlayer: null, rightPlayer: null };
    }
    if (rotated.length === 3) {
      return { me: local, topPlayer: null, leftPlayer: rotated[1], rightPlayer: rotated[2] };
    }
    return {
      me: local,
      leftPlayer: rotated[1],
      topPlayer: rotated[2],
      rightPlayer: rotated[3],
    };
  }, [room.players, myPlayerId]);

  const getSpecialBadge = (card: Card): 'asso-high' | 'asso-low' | 'settebello' | null => {
    if (view.gameType === 'bisca' && isAssoDiDenari(card)) {
      const rule = view.specific.bisca?.assoDenariRule ?? 'highest';
      return rule === 'highest' ? 'asso-high' : 'asso-low';
    }
    if (view.gameType === 'scopa' && card.suit === 'denari' && card.rank === 7) {
      return 'settebello';
    }
    return null;
  };

  /**
   * Non-point gameplay status ONLY (points remain completely hidden until ScoreboardModal).
   */
  const getPlayerStatusText = (p: Player): string | undefined => {
    if (view.gameType === 'durak' && view.specific.durak?.finishedPlayerIds.includes(p.id)) {
      return 'Salvo';
    }
    if (view.gameType === 'bisca' && view.specific.bisca) {
      const bid = view.specific.bisca.bids[p.id];
      const tricks = view.specific.bisca.tricksWon[p.id] ?? 0;
      if (bid === null || bid === undefined) return 'Attesa';
      return `Prese ${tricks}/${bid}`;
    }
    return undefined;
  };

  const getPlayerRoleBadge = (p: Player): string | null => {
    if (view.gameType === 'durak' && view.specific.durak) {
      if (view.specific.durak.finishedPlayerIds.includes(p.id)) return 'Salvo';
      if (view.specific.durak.attackerId === p.id) return 'Attacca';
      if (view.specific.durak.defenderId === p.id) {
        return view.specific.durak.defenderTaking ? 'Raccoglie' : 'Difende';
      }
    }
    if (view.gameType === 'bisca' && view.specific.bisca?.dealerId === p.id) {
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

  const visualTrumpSuit = view.trumpSuit ? resolveVisualSuit(view.trumpSuit, deckStyle) : null;
  const handCount = view.myHand.length;
  const isCompactHand = isShortHeight || handCount >= 7 || width < 350;
  const handCardSize = isCompactHand ? 'sm' : 'md';
  const centerCardSize =
    isShortHeight || (leftPlayer && rightPlayer && width < 400) ? 'sm' : 'md';
  const useFanLayout = !isLandscape && handCount <= 6;
  const isMyTurn = view.currentTurnPlayerId === myPlayerId;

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
                {view.gameType === 'bisca' && view.specific.bisca
                  ? `/${view.specific.bisca.totalRounds}`
                  : ''}
              </Text>
            </View>

            {view.gameType === 'bisca' && view.specific.bisca && (
              <View
                style={[
                  styles.assoChip,
                  view.specific.bisca.assoDenariRule === 'highest'
                    ? styles.assoChipHigh
                    : styles.assoChipLow,
                ]}
              >
                <Text
                  style={[
                    styles.assoChipText,
                    {
                      color:
                        view.specific.bisca.assoDenariRule === 'highest'
                          ? COLORS.goldBright
                          : '#FCA5A5',
                    },
                  ]}
                >
                  A♦ {view.specific.bisca.assoDenariRule === 'highest' ? 'MAX' : 'MIN'}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.hudRight}>
            <Pressable onPress={onToggleDeckStyle} style={styles.deckTogglePill}>
              <Text style={styles.deckToggleText}>
                {deckStyle === 'trevigiane' ? 'Trevisane' : 'Francesi'}
              </Text>
            </Pressable>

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

        {/* Top Opponent Seat */}
        {topPlayer && (
          <View style={styles.topSeatSlot}>
            <PlayerSeat
              player={topPlayer}
              isCurrentTurn={view.currentTurnPlayerId === topPlayer.id}
              isThinking={view.thinkingBotId === topPlayer.id}
              roleBadge={getPlayerRoleBadge(topPlayer)}
              cardCount={view.handCounts[topPlayer.id]}
              statusText={getPlayerStatusText(topPlayer)}
              videoStream={remoteStreams[topPlayer.id]}
              layout="horizontal"
            />
          </View>
        )}

        {/* Middle Arena: Compact Vertical Side Seats | Open Felt Play Surface */}
        <View style={styles.middleRow}>
          {leftPlayer && (
            <View style={styles.sideSeatLeft}>
              <PlayerSeat
                player={leftPlayer}
                isCurrentTurn={view.currentTurnPlayerId === leftPlayer.id}
                isThinking={view.thinkingBotId === leftPlayer.id}
                roleBadge={getPlayerRoleBadge(leftPlayer)}
                cardCount={view.handCounts[leftPlayer.id]}
                statusText={getPlayerStatusText(leftPlayer)}
                videoStream={remoteStreams[leftPlayer.id]}
                layout="vertical"
              />
            </View>
          )}

          {/* Open Center Felt */}
          <View style={styles.centerArena}>
            {/* Classic Italian Deck + Sideways Tucked Briscola */}
            {(view.deckCount > 0 || view.trumpCard || visualTrumpSuit) && (
              <View style={styles.deckBar}>
                {view.deckCount > 0 && view.trumpCard ? (
                  <View style={styles.deckWithTrump}>
                    <View style={styles.trumpUnderneath}>
                      <PlayingCard
                        card={view.trumpCard}
                        deckStyle={deckStyle}
                        size="xs"
                        specialBadge={getSpecialBadge(view.trumpCard)}
                        rotated
                      />
                    </View>
                    <View style={styles.deckStackFront}>
                      <PlayingCard faceDown deckStyle={deckStyle} size="xs" />
                      <View style={styles.deckCountBadge}>
                        <Text style={styles.deckCountText}>{view.deckCount}</Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={styles.deckSimpleRow}>
                    {view.deckCount > 0 && (
                      <View style={styles.deckStackFront}>
                        <PlayingCard faceDown deckStyle={deckStyle} size="xs" />
                        <View style={styles.deckCountBadge}>
                          <Text style={styles.deckCountText}>{view.deckCount}</Text>
                        </View>
                      </View>
                    )}

                    {view.trumpCard ? (
                      <View style={styles.trumpSoloWrap}>
                        <PlayingCard
                          card={view.trumpCard}
                          deckStyle={deckStyle}
                          size="xs"
                          specialBadge={getSpecialBadge(view.trumpCard)}
                          highlighted
                        />
                        <Text style={styles.trumpCaption}>Briscola</Text>
                      </View>
                    ) : visualTrumpSuit ? (
                      <View style={styles.trumpSuitChip}>
                        <SuitSymbol suit={visualTrumpSuit} size={16} />
                        <Text style={styles.trumpSuitChipLabel}>Briscola</Text>
                      </View>
                    ) : null}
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

            {/* Briscola / Tressette / Bisca Tricks */}
            {(view.gameType === 'briscola' ||
              view.gameType === 'tressette' ||
              view.gameType === 'bisca') && (
              <View style={styles.trickArea}>
                {(view.specific.tableCards?.length ?? 0) === 0 ? (
                  <View style={styles.emptyFeltPrompt}>
                    <Text style={styles.emptyFeltText}>
                      {view.phase === 'bidding'
                        ? 'Dichiarazioni in corso...'
                        : isMyTurn
                          ? 'Tocca una carta per giocarla'
                          : 'In attesa della giocata...'}
                    </Text>
                  </View>
                ) : (
                  view.specific.tableCards?.map((tc, idx) => {
                    const p = room.players.find((pl) => pl.id === tc.playerId);
                    const tilt = TRICK_TILTS[idx % TRICK_TILTS.length];
                    return (
                      <View key={tc.card.id} style={styles.trickSlot}>
                        <View style={{ transform: [{ rotate: tilt }] }}>
                          <PlayingCard
                            card={tc.card}
                            deckStyle={deckStyle}
                            size={centerCardSize}
                            specialBadge={getSpecialBadge(tc.card)}
                          />
                        </View>
                        <View style={styles.trickOwnerPill}>
                          <Text style={styles.trickOwnerText} numberOfLines={1}>
                            {p?.nickname ?? ''}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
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
                        <PlayingCard card={d.card} deckStyle={deckStyle} size="xs" />
                        <Text style={styles.drawnMiniName} numberOfLines={1}>
                          {pl?.nickname}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}

            {/* Scopa Open Table */}
            {view.gameType === 'scopa' && (
              <View style={styles.scopaGrid}>
                {(view.specific.scopaTableCards?.length ?? 0) === 0 ? (
                  <View style={styles.emptyFeltPrompt}>
                    <Text style={styles.emptyFeltText}>Tavolo libero · cala una carta</Text>
                  </View>
                ) : (
                  view.specific.scopaTableCards?.map((card) => (
                    <PlayingCard
                      key={card.id}
                      card={card}
                      deckStyle={deckStyle}
                      size="sm"
                      specialBadge={getSpecialBadge(card)}
                    />
                  ))
                )}
              </View>
            )}

            {/* Durak Attack/Defense Pairs */}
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
                            deckStyle={deckStyle}
                            size="sm"
                            highlighted={isTargetable}
                          />
                          {pair.defense && (
                            <View style={styles.durakDefenseOverlay}>
                              <PlayingCard
                                card={pair.defense}
                                deckStyle={deckStyle}
                                size="sm"
                              />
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
                exiting={FadeOut.duration(260)}
                style={styles.scopaBanner}
              >
                <Ionicons name="sparkles" size={18} color="#1A1405" />
                <Text style={styles.scopaBannerText}>{scopaBanner}</Text>
              </Animated.View>
            )}
          </View>

          {rightPlayer && (
            <View style={styles.sideSeatRight}>
              <PlayerSeat
                player={rightPlayer}
                isCurrentTurn={view.currentTurnPlayerId === rightPlayer.id}
                isThinking={view.thinkingBotId === rightPlayer.id}
                roleBadge={getPlayerRoleBadge(rightPlayer)}
                cardCount={view.handCounts[rightPlayer.id]}
                statusText={getPlayerStatusText(rightPlayer)}
                videoStream={remoteStreams[rightPlayer.id]}
                layout="vertical"
              />
            </View>
          )}
        </View>

        {/* Floating Bisca Bidding Strip (sits directly above your hand so you can inspect your cards!) */}
        {view.gameType === 'bisca' &&
          view.phase === 'bidding' &&
          view.currentTurnPlayerId === myPlayerId &&
          view.specific.bisca && (
            <View style={styles.biscaBidStrip}>
              <View style={styles.biscaBidHeader}>
                <Text style={styles.biscaBidTitle}>Quante prese dichiari?</Text>
                {view.specific.bisca.forbiddenBid !== null && (
                  <Text style={styles.biscaBidHookNote}>
                    No {view.specific.bisca.forbiddenBid}
                  </Text>
                )}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.biscaBidRow}
              >
                {Array.from(
                  { length: view.specific.bisca.cardsThisRound + 1 },
                  (_, n) => {
                    const forbidden = view.specific.bisca?.forbiddenBid === n;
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

        {/* Sleek Floating Action Ticker */}
        <View style={styles.tickerWrap}>
          <View style={[styles.tickerPill, isMyTurn && styles.tickerPillActive]}>
            <Text style={styles.tickerText} numberOfLines={2}>
              {selectedDefenseCardId
                ? 'Tocca la carta evidenziata sul tavolo da battere'
                : view.lastActionText}
            </Text>
          </View>
        </View>

        {/* Tactile Player Hand Directly Over the Emerald Felt */}
        <View style={[styles.handDock, isLandscape && styles.handDockLandscape]}>
          {isLandscape && me && (
            <View style={styles.landscapeMeCol}>
              <PlayerSeat
                player={me}
                isMe
                isCurrentTurn={isMyTurn}
                roleBadge={getPlayerRoleBadge(me)}
                statusText={getPlayerStatusText(me)}
                videoStream={localStream}
                layout="horizontal"
              />
            </View>
          )}

          {useFanLayout ? (
            <View style={styles.fanRow}>
              {view.myHand.map((card, idx) => {
                const isPlayable = playableSet.has(card.id);
                const isSelected = selectedDefenseCardId === card.id;
                const shouldDim =
                  view.phase === 'playing' &&
                  view.playableCardIds.length > 0 &&
                  !isPlayable;
                const mid = (handCount - 1) / 2;
                const offset = idx - mid;
                const angle = handCount <= 1 ? 0 : offset * (handCount <= 3 ? 4.2 : 3.2);
                const arcY = Math.abs(offset) * Math.abs(offset) * 1.8 - (isPlayable ? 5 : 0);
                const overlap = handCount >= 5 ? -10 : handCount === 4 ? -4 : 4;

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
                      deckStyle={deckStyle}
                      size={handCardSize}
                      playable={isPlayable}
                      selected={isSelected}
                      dimmed={shouldDim}
                      specialBadge={getSpecialBadge(card)}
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
              {view.myHand.map((card, idx) => {
                const isPlayable = playableSet.has(card.id);
                const isSelected = selectedDefenseCardId === card.id;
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
                      deckStyle={deckStyle}
                      size={handCardSize}
                      playable={isPlayable}
                      selected={isSelected}
                      dimmed={shouldDim}
                      specialBadge={getSpecialBadge(card)}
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
          deckStyle={deckStyle}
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
    paddingTop: 10,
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
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    flexShrink: 1,
  },
  gameBadgeTitle: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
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
    fontSize: 11.5,
    fontWeight: '700',
  },
  assoChip: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  assoChipHigh: {
    backgroundColor: 'rgba(227, 182, 91, 0.18)',
    borderColor: COLORS.gold,
  },
  assoChipLow: {
    backgroundColor: 'rgba(224, 85, 85, 0.22)',
    borderColor: COLORS.danger,
  },
  assoChipText: {
    fontSize: 10,
    fontWeight: '900',
  },
  deckTogglePill: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(227, 182, 91, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.45)',
  },
  deckToggleText: {
    color: COLORS.goldBright,
    fontSize: 11,
    fontWeight: '800',
  },
  topSeatSlot: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  middleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  sideSeatLeft: {
    zIndex: 4,
    alignSelf: 'center',
  },
  sideSeatRight: {
    zIndex: 4,
    alignSelf: 'center',
  },
  centerArena: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 4,
  },
  deckBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  deckWithTrump: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 26,
    position: 'relative',
  },
  trumpUnderneath: {
    position: 'absolute',
    right: -2,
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
  trickArea: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    minHeight: 110,
  },
  trickSlot: {
    alignItems: 'center',
    gap: 5,
  },
  trickOwnerPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.70)',
  },
  trickOwnerText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
    maxWidth: 74,
  },
  emptyFeltPrompt: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.44)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  emptyFeltText: {
    color: 'rgba(244, 247, 244, 0.78)',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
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
  scopaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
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
  biscaBidStrip: {
    marginHorizontal: 12,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(6, 22, 15, 0.86)',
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
    fontSize: 13,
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
  tickerWrap: {
    alignItems: 'center',
    paddingHorizontal: 14,
    marginBottom: 4,
  },
  tickerPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    maxWidth: '94%',
  },
  tickerPillActive: {
    borderColor: 'rgba(227, 182, 91, 0.45)',
    backgroundColor: 'rgba(13, 39, 27, 0.78)',
  },
  tickerText: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  handDock: {
    paddingTop: 8,
    paddingBottom: 4,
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
