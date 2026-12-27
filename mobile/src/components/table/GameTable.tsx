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
  const { isLandscape, isShortHeight } = useResponsiveLayout();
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

  const getPlayerScoreText = (p: Player): string => {
    const key = view.isTeamGame ? `team-${p.team ?? 0}` : p.id;
    const score = view.scores[key] ?? 0;
    if (view.gameType === 'durak') {
      return view.specific.durak?.finishedPlayerIds.includes(p.id) ? 'Salvo' : '';
    }
    if (view.gameType === 'scopa') {
      const sc = view.specific.scopaCounts?.[key] ?? 0;
      return `${score} pt${sc > 0 ? ` · ${sc}S` : ''}`;
    }
    if (view.gameType === 'briscola') {
      return `${score} pt`;
    }
    if (view.gameType === 'tressette') {
      return `${score}/${view.specific.tressetteTargetScore ?? 21} pt`;
    }
    return `${score} pt`;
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
      return view.phase === 'bidding' ? 'Dichiara' : 'Turno';
    }
    return null;
  };

  const getPlayerBidText = (p: Player): string | undefined => {
    if (view.gameType !== 'bisca' || !view.specific.bisca) return undefined;
    const bid = view.specific.bisca.bids[p.id];
    const tricks = view.specific.bisca.tricksWon[p.id] ?? 0;
    if (bid === null || bid === undefined) return 'Attesa chiamata';
    return `Prese: ${tricks}/${bid}`;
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
  const handCardSize = isShortHeight || view.myHand.length > 7 ? 'sm' : 'md';
  const centerCardSize = isShortHeight ? 'sm' : 'md';

  return (
    <View style={styles.root}>
      {/* Compact Header Bar */}
      <View style={[styles.topBar, isShortHeight && styles.topBarCompact]}>
        <Pressable
          onPress={isHost ? onReturnLobby : onLeave}
          style={styles.topIconBtn}
          hitSlop={6}
        >
          <Ionicons name="chevron-back" size={19} color={COLORS.textPrimary} />
        </Pressable>

        <View style={styles.topTitleGroup}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {gameMeta.shortTitle} · #{room.code}
          </Text>
          <Text style={styles.topSubtitle} numberOfLines={1}>
            Mano {view.roundNumber}
            {view.gameType === 'bisca' && view.specific.bisca
              ? `/${view.specific.bisca.totalRounds} · ${view.specific.bisca.cardsThisRound} carte`
              : ''}
          </Text>
        </View>

        <View style={styles.topActions}>
          {view.gameType === 'bisca' && view.specific.bisca && (
            <View
              style={[
                styles.assoRuleChip,
                view.specific.bisca.assoDenariRule === 'highest'
                  ? styles.assoRuleChipHigh
                  : styles.assoRuleChipLow,
              ]}
            >
              <Text
                style={[
                  styles.assoRuleChipText,
                  {
                    color:
                      view.specific.bisca.assoDenariRule === 'highest'
                        ? COLORS.gold
                        : '#FCA5A5',
                  },
                ]}
              >
                A♦ {view.specific.bisca.assoDenariRule === 'highest' ? 'MAX' : 'MIN'}
              </Text>
            </View>
          )}
          <Pressable onPress={onToggleDeckStyle} style={styles.deckPill}>
            <Text style={styles.deckPillText}>
              {deckStyle === 'trevigiane' ? 'Trev.' : 'Fran.'}
            </Text>
          </Pressable>
          <Pressable onPress={onToggleMute} style={styles.topIconBtn}>
            <Ionicons
              name={soundMuted ? 'volume-mute' : 'volume-high'}
              size={17}
              color={soundMuted ? COLORS.textMuted : COLORS.gold}
            />
          </Pressable>
          <Pressable onPress={() => setRulesOpen(true)} style={styles.topIconBtn}>
            <Ionicons name="help-circle-outline" size={19} color={COLORS.textSecondary} />
          </Pressable>
        </View>
      </View>

      {/* Main Felt Arena */}
      <View style={[styles.tableOuter, isShortHeight && styles.tableOuterCompact]}>
        <View style={styles.walnutFrame}>
          <View style={styles.feltTable}>
            <FeltBackground />

            {/* Top Seat */}
            {topPlayer && (
              <View style={styles.topSeatSlot}>
                <PlayerSeat
                  player={topPlayer}
                  isCurrentTurn={view.currentTurnPlayerId === topPlayer.id}
                  isThinking={view.thinkingBotId === topPlayer.id}
                  roleBadge={getPlayerRoleBadge(topPlayer)}
                  cardCount={view.handCounts[topPlayer.id]}
                  scoreText={getPlayerScoreText(topPlayer)}
                  bidText={getPlayerBidText(topPlayer)}
                  videoStream={remoteStreams[topPlayer.id]}
                  compact
                />
              </View>
            )}

            {/* Middle Row: Left | Center | Right */}
            <View style={styles.middleRow}>
              {leftPlayer && (
                <View style={styles.sideSeat}>
                  <PlayerSeat
                    player={leftPlayer}
                    isCurrentTurn={view.currentTurnPlayerId === leftPlayer.id}
                    isThinking={view.thinkingBotId === leftPlayer.id}
                    roleBadge={getPlayerRoleBadge(leftPlayer)}
                    cardCount={view.handCounts[leftPlayer.id]}
                    scoreText={getPlayerScoreText(leftPlayer)}
                    bidText={getPlayerBidText(leftPlayer)}
                    videoStream={remoteStreams[leftPlayer.id]}
                    compact
                  />
                </View>
              )}

              {/* Center Play Surface */}
              <View style={styles.centerArena}>
                {(view.deckCount > 0 || view.trumpCard || visualTrumpSuit) && (
                  <View style={styles.deckStrip}>
                    {view.deckCount > 0 && (
                      <View style={styles.deckPileWrap}>
                        <PlayingCard faceDown deckStyle={deckStyle} size="xs" />
                        <View style={styles.deckBadge}>
                          <Text style={styles.deckBadgeText}>{view.deckCount}</Text>
                        </View>
                      </View>
                    )}

                    {view.trumpCard ? (
                      <View style={styles.trumpWrap}>
                        <PlayingCard
                          card={view.trumpCard}
                          deckStyle={deckStyle}
                          size="xs"
                          specialBadge={getSpecialBadge(view.trumpCard)}
                          highlighted
                        />
                        <Text style={styles.trumpMiniLabel}>Briscola</Text>
                      </View>
                    ) : visualTrumpSuit ? (
                      <View style={styles.trumpSuitChip}>
                        <SuitSymbol suit={visualTrumpSuit} size={16} />
                        <Text style={styles.trumpMiniLabel}>Briscola</Text>
                      </View>
                    ) : null}

                    {view.gameType === 'durak' && (view.specific.durak?.discardCount ?? 0) > 0 && (
                      <View style={styles.discardChip}>
                        <Text style={styles.discardText}>
                          Bito: {view.specific.durak?.discardCount}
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
                      <Text style={styles.feltHint}>
                        {view.phase === 'bidding'
                          ? 'Fase dichiarazioni in corso...'
                          : 'Tocca una carta per giocarla'}
                      </Text>
                    ) : (
                      view.specific.tableCards?.map((tc) => {
                        const p = room.players.find((pl) => pl.id === tc.playerId);
                        return (
                          <View key={tc.card.id} style={styles.trickSlot}>
                            <PlayingCard
                              card={tc.card}
                              deckStyle={deckStyle}
                              size={centerCardSize}
                              specialBadge={getSpecialBadge(tc.card)}
                            />
                            <Text style={styles.trickOwner} numberOfLines={1}>
                              {p?.nickname ?? ''}
                            </Text>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {/* 2p Tressette revealed draw */}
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
                      <Text style={styles.feltHint}>Tavolo vuoto · cala una carta</Text>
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

                {/* Durak Bouts */}
                {view.gameType === 'durak' && view.specific.durak && (
                  <View style={styles.durakArena}>
                    {view.specific.durak.boutPairs.length === 0 ? (
                      <Text style={styles.feltHint}>
                        {view.specific.durak.attackerId === myPlayerId
                          ? 'Tocca una carta per attaccare'
                          : `Attesa attacco di ${room.players.find((p) => p.id === view.specific.durak?.attackerId)?.nickname ?? ''}...`}
                      </Text>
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
                            <Text style={styles.durakBtnText}>Prendi</Text>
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

                {/* Bisca Bidding Prompt */}
                {view.gameType === 'bisca' &&
                  view.phase === 'bidding' &&
                  view.currentTurnPlayerId === myPlayerId &&
                  view.specific.bisca && (
                    <View style={styles.biscaBidCard}>
                      <Text style={styles.biscaBidTitle}>
                        Quante prese dichiari?
                      </Text>
                      {view.specific.bisca.forbiddenBid !== null && (
                        <Text style={styles.biscaBidHookNote}>
                          Mazziere: non puoi chiamare {view.specific.bisca.forbiddenBid}.
                        </Text>
                      )}
                      <View style={styles.biscaBidRow}>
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
                      </View>
                    </View>
                  )}

                {/* Scopa Celebration Banner */}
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
                <View style={styles.sideSeat}>
                  <PlayerSeat
                    player={rightPlayer}
                    isCurrentTurn={view.currentTurnPlayerId === rightPlayer.id}
                    isThinking={view.thinkingBotId === rightPlayer.id}
                    roleBadge={getPlayerRoleBadge(rightPlayer)}
                    cardCount={view.handCounts[rightPlayer.id]}
                    scoreText={getPlayerScoreText(rightPlayer)}
                    bidText={getPlayerBidText(rightPlayer)}
                    videoStream={remoteStreams[rightPlayer.id]}
                    compact
                  />
                </View>
              )}
            </View>

            {/* Ticker */}
            <View style={styles.ticker}>
              <Text style={styles.tickerText} numberOfLines={2}>
                {selectedDefenseCardId
                  ? 'Tocca la carta evidenziata sul tavolo da battere'
                  : view.lastActionText}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Bottom Hand + Controls */}
      <View
        style={[
          styles.bottomZone,
          isLandscape && styles.bottomZoneLandscape,
        ]}
      >
        {isLandscape && me && (
          <View style={styles.landscapeMeCol}>
            <PlayerSeat
              player={me}
              isMe
              isCurrentTurn={view.currentTurnPlayerId === me.id}
              roleBadge={getPlayerRoleBadge(me)}
              scoreText={getPlayerScoreText(me)}
              bidText={getPlayerBidText(me)}
              videoStream={localStream}
              compact
            />
          </View>
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.handScroll,
            isShortHeight && styles.handScrollCompact,
          ]}
        >
          {view.myHand.map((card, idx) => {
            const isPlayable = playableSet.has(card.id);
            const isSelected = selectedDefenseCardId === card.id;
            const shouldDim =
              view.phase === 'playing' &&
              view.playableCardIds.length > 0 &&
              !isPlayable;
            return (
              <View key={card.id} style={styles.handCardWrap}>
                <PlayingCard
                  card={card}
                  deckStyle={deckStyle}
                  size={handCardSize}
                  playable={isPlayable}
                  selected={isSelected}
                  dimmed={shouldDim}
                  specialBadge={getSpecialBadge(card)}
                  enterDelayMs={idx * 22}
                  onPress={isPlayable ? () => handleTapHandCard(card) : undefined}
                />
              </View>
            );
          })}
        </ScrollView>

        {isLandscape ? (
          <View style={styles.mediaControlGroupCol}>
            <Pressable
              onPress={onToggleAudio}
              style={[styles.controlCircleSmall, audioEnabled && styles.controlCircleOn]}
            >
              <Ionicons
                name={audioEnabled ? 'mic' : 'mic-off'}
                size={18}
                color={audioEnabled ? '#042214' : COLORS.textPrimary}
              />
            </Pressable>
            <Pressable
              onPress={onToggleVideo}
              style={[styles.controlCircleSmall, videoEnabled && styles.controlCircleOn]}
            >
              <Ionicons
                name={videoEnabled ? 'videocam' : 'videocam-off'}
                size={18}
                color={videoEnabled ? '#042214' : COLORS.textPrimary}
              />
            </Pressable>
          </View>
        ) : (
          <View style={styles.bottomControlsRow}>
            {me && (
              <PlayerSeat
                player={me}
                isMe
                isCurrentTurn={view.currentTurnPlayerId === me.id}
                roleBadge={getPlayerRoleBadge(me)}
                scoreText={getPlayerScoreText(me)}
                bidText={getPlayerBidText(me)}
                videoStream={localStream}
                compact
              />
            )}

            <View style={styles.mediaControlGroup}>
              <Pressable
                onPress={onToggleAudio}
                style={[styles.controlCircle, audioEnabled && styles.controlCircleOn]}
              >
                <Ionicons
                  name={audioEnabled ? 'mic' : 'mic-off'}
                  size={19}
                  color={audioEnabled ? '#042214' : COLORS.textPrimary}
                />
              </Pressable>
              <Pressable
                onPress={onToggleVideo}
                style={[styles.controlCircle, videoEnabled && styles.controlCircleOn]}
              >
                <Ionicons
                  name={videoEnabled ? 'videocam' : 'videocam-off'}
                  size={19}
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
    backgroundColor: COLORS.bgOuter,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: COLORS.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  topBarCompact: {
    paddingVertical: 4,
  },
  topIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleGroup: {
    flex: 1,
    paddingHorizontal: 8,
  },
  topTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  topSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  assoRuleChip: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  assoRuleChipHigh: {
    backgroundColor: COLORS.goldSoft,
    borderColor: COLORS.borderStrong,
  },
  assoRuleChipLow: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: 'rgba(224, 85, 85, 0.45)',
  },
  assoRuleChipText: {
    fontSize: 10,
    fontWeight: '900',
  },
  deckPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldSoft,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  deckPillText: {
    color: COLORS.gold,
    fontSize: 10.5,
    fontWeight: '800',
  },
  tableOuter: {
    flex: 1,
    padding: 7,
  },
  tableOuterCompact: {
    padding: 4,
  },
  walnutFrame: {
    flex: 1,
    borderRadius: 28,
    padding: 4,
    backgroundColor: COLORS.feltRail,
    borderWidth: 1,
    borderColor: COLORS.feltRailInner,
  },
  feltTable: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    padding: 8,
    justifyContent: 'space-between',
    position: 'relative',
  },
  topSeatSlot: {
    alignItems: 'center',
    marginBottom: 2,
    zIndex: 4,
  },
  middleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sideSeat: {
    alignSelf: 'center',
    zIndex: 4,
  },
  centerArena: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  deckStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(6, 20, 14, 0.45)',
  },
  deckPileWrap: {
    position: 'relative',
  },
  deckBadge: {
    position: 'absolute',
    top: -6,
    right: -7,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  deckBadgeText: {
    color: '#1A1405',
    fontSize: 10.5,
    fontWeight: '900',
  },
  trumpWrap: {
    alignItems: 'center',
    gap: 1,
  },
  trumpSuitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(251, 247, 238, 0.12)',
  },
  trumpMiniLabel: {
    color: COLORS.gold,
    fontSize: 9.5,
    fontWeight: '800',
  },
  discardChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  discardText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  trickArea: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    minHeight: 88,
  },
  trickSlot: {
    alignItems: 'center',
    gap: 3,
  },
  trickOwner: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    maxWidth: 72,
  },
  tressetteDrawnBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(6, 17, 12, 0.55)',
  },
  tressetteDrawnLabel: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
  },
  drawnMiniItem: {
    alignItems: 'center',
    gap: 1,
  },
  drawnMiniName: {
    color: COLORS.textSecondary,
    fontSize: 8.5,
    maxWidth: 44,
  },
  scopaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 4,
  },
  durakArena: {
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  durakPairsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  durakPairSlot: {
    position: 'relative',
    paddingRight: 13,
    paddingBottom: 13,
  },
  durakDefenseOverlay: {
    position: 'absolute',
    top: 13,
    left: 13,
    transform: [{ rotate: '8deg' }],
  },
  durakActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  durakTakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.danger,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  durakBitoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  durakBtnText: {
    color: '#FFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  durakBitoText: {
    color: '#1A1405',
    fontSize: 12.5,
    fontWeight: '800',
  },
  biscaBidCard: {
    backgroundColor: 'rgba(8, 22, 16, 0.94)',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    padding: 10,
    alignItems: 'center',
    gap: 6,
    width: '100%',
    maxWidth: 320,
  },
  biscaBidTitle: {
    color: COLORS.gold,
    fontSize: 13.5,
    fontWeight: '800',
  },
  biscaBidHookNote: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    textAlign: 'center',
  },
  biscaBidRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 7,
  },
  bidNumberBtn: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bidNumberForbidden: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: COLORS.danger,
  },
  bidNumberText: {
    color: '#1A1405',
    fontSize: 14,
    fontWeight: '900',
  },
  bidNumberTextForbidden: {
    color: COLORS.danger,
    textDecorationLine: 'line-through',
  },
  scopaBanner: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 10,
  },
  scopaBannerText: {
    color: '#1A1405',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  feltHint: {
    color: 'rgba(244, 247, 244, 0.58)',
    fontSize: 12,
    textAlign: 'center',
    fontStyle: 'italic',
    paddingHorizontal: 12,
  },
  ticker: {
    backgroundColor: 'rgba(5, 15, 11, 0.68)',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
    zIndex: 3,
  },
  tickerText: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  bottomZone: {
    backgroundColor: COLORS.bgSurface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 6,
  },
  bottomZoneLandscape: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 8,
  },
  landscapeMeCol: {
    justifyContent: 'center',
  },
  handScroll: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 6,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  handScrollCompact: {
    paddingTop: 2,
    paddingBottom: 2,
  },
  handCardWrap: {
    marginHorizontal: 1,
  },
  bottomControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  mediaControlGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  mediaControlGroupCol: {
    flexDirection: 'column',
    gap: 6,
  },
  controlCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlCircleSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlCircleOn: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
});
