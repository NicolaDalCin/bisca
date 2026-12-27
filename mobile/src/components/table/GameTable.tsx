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
  Player,
  resolveVisualSuit,
  RoomPublicState,
} from '@bisca/shared';
import { GAMES_META } from '../../lib/gameRules';
import { COLORS, RADIUS } from '../../theme/tokens';
import { PlayingCard } from '../cards/PlayingCard';
import { SuitSymbol } from '../cards/SuitSymbols';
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
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedDefenseCardId, setSelectedDefenseCardId] = useState<string | null>(null);
  const [scopaBanner, setScopaBanner] = useState<string | null>(null);

  const lastSeqRef = useRef<number>(0);
  const prevTurnRef = useRef<string | null>(null);

  const isHost = room.hostId === myPlayerId;
  const gameMeta = GAMES_META[view.gameType];
  const playableSet = useMemo(() => new Set(view.playableCardIds), [view.playableCardIds]);

  // Trigger sound effects, haptics, and Scopa banner on new server events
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

  // Gentle chime when turn transitions to local player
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

  // Clear pending defense selection when state updates
  useEffect(() => {
    if (selectedDefenseCardId && !playableSet.has(selectedDefenseCardId)) {
      setSelectedDefenseCardId(null);
    }
  }, [playableSet, selectedDefenseCardId]);

  // Rotate seats around the table so local player is always at the bottom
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

    // Special case: Durak defender holding a card that can beat 2+ undefended attack cards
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

  return (
    <View style={styles.root}>
      {/* Compact Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={isHost ? onReturnLobby : onLeave}
          style={styles.topIconBtn}
          hitSlop={6}
        >
          <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
        </Pressable>

        <View style={styles.topTitleGroup}>
          <Text style={styles.topTitle}>
            {gameMeta.title} · #{room.code}
          </Text>
          <Text style={styles.topSubtitle}>
            Mano {view.roundNumber}
            {view.gameType === 'bisca' && view.specific.bisca
              ? `/${view.specific.bisca.totalRounds} (${view.specific.bisca.cardsThisRound} carte)`
              : ''}
          </Text>
        </View>

        <View style={styles.topActions}>
          <Pressable onPress={onToggleDeckStyle} style={styles.deckPill}>
            <Text style={styles.deckPillText}>
              {deckStyle === 'trevigiane' ? 'Trev.' : 'Fran.'}
            </Text>
          </Pressable>
          <Pressable onPress={onToggleMute} style={styles.topIconBtn}>
            <Ionicons
              name={soundMuted ? 'volume-mute' : 'volume-high'}
              size={18}
              color={soundMuted ? COLORS.textMuted : COLORS.gold}
            />
          </Pressable>
          <Pressable onPress={() => setRulesOpen(true)} style={styles.topIconBtn}>
            <Ionicons name="help-circle-outline" size={20} color={COLORS.textSecondary} />
          </Pressable>
        </View>
      </View>

      {/* Main Felt Arena */}
      <View style={styles.tableOuter}>
        <View style={styles.feltTable}>
          {/* Top Seat (2p opponent or 4p partner) */}
          {topPlayer && (
            <View style={styles.topSeatSlot}>
              <PlayerSeat
                player={topPlayer}
                isCurrentTurn={view.currentTurnPlayerId === topPlayer.id}
                roleBadge={getPlayerRoleBadge(topPlayer)}
                cardCount={view.handCounts[topPlayer.id]}
                scoreText={getPlayerScoreText(topPlayer)}
                bidText={getPlayerBidText(topPlayer)}
                videoStream={remoteStreams[topPlayer.id]}
                compact
              />
            </View>
          )}

          {/* Middle Row: Left Seat | Felt Center | Right Seat */}
          <View style={styles.middleRow}>
            {leftPlayer && (
              <View style={styles.sideSeatLeft}>
                <PlayerSeat
                  player={leftPlayer}
                  isCurrentTurn={view.currentTurnPlayerId === leftPlayer.id}
                  roleBadge={getPlayerRoleBadge(leftPlayer)}
                  cardCount={view.handCounts[leftPlayer.id]}
                  scoreText={getPlayerScoreText(leftPlayer)}
                  bidText={getPlayerBidText(leftPlayer)}
                  videoStream={remoteStreams[leftPlayer.id]}
                  compact
                />
              </View>
            )}

            {/* Center Felt Surface */}
            <View style={styles.centerArena}>
              {/* Deck + Trump Badge (Briscola, Durak, Bisca, Scopa, 2p Tressette) */}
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
                        highlighted
                      />
                      <Text style={styles.trumpMiniLabel}>Briscola</Text>
                    </View>
                  ) : visualTrumpSuit ? (
                    <View style={styles.trumpSuitChip}>
                      <SuitSymbol suit={visualTrumpSuit} size={18} />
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

              {/* GAME-SPECIFIC CENTER TABLE */}
              {/* 1. Briscola / Tressette / Bisca Trick Area */}
              {(view.gameType === 'briscola' ||
                view.gameType === 'tressette' ||
                view.gameType === 'bisca') && (
                <View style={styles.trickArea}>
                  {(view.specific.tableCards?.length ?? 0) === 0 ? (
                    <Text style={styles.feltHint}>
                      {view.phase === 'bidding'
                        ? 'Fase dichiarazioni in corso...'
                        : 'Tocca una carta per giocarla sul tavolo'}
                    </Text>
                  ) : (
                    view.specific.tableCards?.map((tc) => {
                      const p = room.players.find((pl) => pl.id === tc.playerId);
                      return (
                        <View key={tc.card.id} style={styles.trickSlot}>
                          <PlayingCard card={tc.card} deckStyle={deckStyle} size="md" />
                          <Text style={styles.trickOwner} numberOfLines={1}>
                            {p?.nickname ?? ''}
                          </Text>
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {/* 2p Tressette last drawn reveal */}
              {view.gameType === 'tressette' &&
                view.specific.tressetteLastDrawn &&
                view.specific.tressetteLastDrawn.length > 0 && (
                  <View style={styles.tressetteDrawnBar}>
                    <Text style={styles.tressetteDrawnLabel}>Ultime pescate:</Text>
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

              {/* 2. Scopa Open Table Cards */}
              {view.gameType === 'scopa' && (
                <View style={styles.scopaGrid}>
                  {(view.specific.scopaTableCards?.length ?? 0) === 0 ? (
                    <Text style={styles.feltHint}>Tavolo vuoto! Cala una carta.</Text>
                  ) : (
                    view.specific.scopaTableCards?.map((card) => (
                      <PlayingCard
                        key={card.id}
                        card={card}
                        deckStyle={deckStyle}
                        size="sm"
                      />
                    ))
                  )}
                </View>
              )}

              {/* 3. Durak Attack/Defense Bout Pairs */}
              {view.gameType === 'durak' && view.specific.durak && (
                <View style={styles.durakArena}>
                  {view.specific.durak.boutPairs.length === 0 ? (
                    <Text style={styles.feltHint}>
                      {view.specific.durak.attackerId === myPlayerId
                        ? 'Tocca una carta per iniziare l’attacco!'
                        : `In attesa dell’attacco di ${room.players.find((p) => p.id === view.specific.durak?.attackerId)?.nickname ?? ''}...`}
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

                  {/* Durak Take / Bito Action Buttons */}
                  {(view.specific.durak.canTake || view.specific.durak.canPassBito) && (
                    <View style={styles.durakActionsRow}>
                      {view.specific.durak.canTake && (
                        <Pressable
                          style={styles.durakTakeBtn}
                          onPress={() => onSendAction({ type: 'DURAK_TAKE' })}
                        >
                          <Ionicons name="hand-left-outline" size={16} color="#FFF" />
                          <Text style={styles.durakBtnText}>Prendi carte</Text>
                        </Pressable>
                      )}
                      {view.specific.durak.canPassBito && (
                        <Pressable
                          style={styles.durakBitoBtn}
                          onPress={() => onSendAction({ type: 'DURAK_PASS' })}
                        >
                          <Ionicons name="checkmark-done" size={16} color="#1A1405" />
                          <Text style={styles.durakBitoText}>
                            {view.specific.durak.defenderTaking ? 'Fatto (Conferma)' : 'Bito / Passo'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>
              )}

              {/* 4. Bisca (Oh Hell) Bidding Bar */}
              {view.gameType === 'bisca' &&
                view.phase === 'bidding' &&
                view.currentTurnPlayerId === myPlayerId &&
                view.specific.bisca && (
                  <View style={styles.biscaBidCard}>
                    <Text style={styles.biscaBidTitle}>
                      Quante prese pensi di fare?
                    </Text>
                    {view.specific.bisca.forbiddenBid !== null && (
                      <Text style={styles.biscaBidHookNote}>
                        Sei il mazziere: non puoi chiamare {view.specific.bisca.forbiddenBid}.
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

              {/* Scopa! Celebration Toast */}
              {scopaBanner && (
                <Animated.View
                  entering={ZoomIn.springify()}
                  exiting={FadeOut.duration(260)}
                  style={styles.scopaBanner}
                >
                  <Ionicons name="sparkles" size={20} color="#1A1405" />
                  <Text style={styles.scopaBannerText}>{scopaBanner}</Text>
                </Animated.View>
              )}
            </View>

            {rightPlayer && (
              <View style={styles.sideSeatRight}>
                <PlayerSeat
                  player={rightPlayer}
                  isCurrentTurn={view.currentTurnPlayerId === rightPlayer.id}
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

          {/* Status Ticker */}
          <View style={styles.ticker}>
            <Text style={styles.tickerText} numberOfLines={2}>
              {selectedDefenseCardId
                ? 'Tocca la carta d’attacco evidenziata sul tavolo che vuoi battere!'
                : view.lastActionText}
            </Text>
          </View>
        </View>
      </View>

      {/* Bottom Zone: Local Player Hand + Video/Audio Controls */}
      <View style={styles.bottomZone}>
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
              <View key={card.id} style={styles.handCardWrap}>
                <PlayingCard
                  card={card}
                  deckStyle={deckStyle}
                  size={view.myHand.length > 7 ? 'sm' : 'md'}
                  playable={isPlayable}
                  selected={isSelected}
                  dimmed={shouldDim}
                  enterDelayMs={idx * 25}
                  onPress={isPlayable ? () => handleTapHandCard(card) : undefined}
                />
              </View>
            );
          })}
        </ScrollView>

        {/* Bottom Player Seat + Mic/Cam Bar */}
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
                size={20}
                color={audioEnabled ? '#042214' : COLORS.textPrimary}
              />
            </Pressable>
            <Pressable
              onPress={onToggleVideo}
              style={[styles.controlCircle, videoEnabled && styles.controlCircleOn]}
            >
              <Ionicons
                name={videoEnabled ? 'videocam' : 'videocam-off'}
                size={20}
                color={videoEnabled ? '#042214' : COLORS.textPrimary}
              />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Scopa Multi-Capture Choice Modal */}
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

      {/* Round / Match Over Scoreboard */}
      <ScoreboardModal
        visible={view.phase === 'round_over' || view.phase === 'game_over'}
        view={view}
        players={room.players}
        isHost={isHost}
        onNextRound={() => onSendAction({ type: 'NEXT_ROUND' })}
        onRematch={onRematch}
        onReturnLobby={onReturnLobby}
      />

      {/* Rules Modal */}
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  topIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleGroup: {
    flex: 1,
    paddingHorizontal: 10,
  },
  topTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  topSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deckPill: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldSoft,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  deckPillText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '800',
  },
  tableOuter: {
    flex: 1,
    padding: 8,
  },
  feltTable: {
    flex: 1,
    backgroundColor: COLORS.feltMid,
    borderRadius: 28,
    borderWidth: 5,
    borderColor: COLORS.feltRail,
    padding: 10,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  topSeatSlot: {
    alignItems: 'center',
    marginBottom: 4,
  },
  middleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sideSeatLeft: {
    alignSelf: 'center',
    zIndex: 4,
  },
  sideSeatRight: {
    alignSelf: 'center',
    zIndex: 4,
  },
  centerArena: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 4,
  },
  deckStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(6, 22, 15, 0.42)',
  },
  deckPileWrap: {
    position: 'relative',
  },
  deckBadge: {
    position: 'absolute',
    top: -6,
    right: -8,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  deckBadgeText: {
    color: '#1A1405',
    fontSize: 11,
    fontWeight: '900',
  },
  trumpWrap: {
    alignItems: 'center',
    gap: 2,
  },
  trumpSuitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(250, 246, 236, 0.12)',
  },
  trumpMiniLabel: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
  },
  discardChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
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
    gap: 10,
    minHeight: 116,
  },
  trickSlot: {
    alignItems: 'center',
    gap: 4,
  },
  trickOwner: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
    maxWidth: 74,
  },
  tressetteDrawnBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(6, 17, 12, 0.5)',
  },
  tressetteDrawnLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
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
    paddingVertical: 6,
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
    paddingVertical: 4,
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
    transform: [{ rotate: '8deg' }],
  },
  durakActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  durakTakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.danger,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  durakBitoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  durakBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  durakBitoText: {
    color: '#1A1405',
    fontSize: 13,
    fontWeight: '800',
  },
  biscaBidCard: {
    backgroundColor: 'rgba(8, 24, 17, 0.94)',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    padding: 12,
    alignItems: 'center',
    gap: 8,
    width: '100%',
    maxWidth: 320,
  },
  biscaBidTitle: {
    color: COLORS.gold,
    fontSize: 14,
    fontWeight: '800',
  },
  biscaBidHookNote: {
    color: COLORS.textSecondary,
    fontSize: 11,
    textAlign: 'center',
  },
  biscaBidRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  bidNumberBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
    fontSize: 15,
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
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 10,
  },
  scopaBannerText: {
    color: '#1A1405',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
  },
  feltHint: {
    color: 'rgba(243, 247, 244, 0.55)',
    fontSize: 12.5,
    textAlign: 'center',
    fontStyle: 'italic',
    paddingHorizontal: 14,
  },
  ticker: {
    backgroundColor: 'rgba(5, 16, 11, 0.65)',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
  },
  tickerText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  bottomZone: {
    backgroundColor: COLORS.bgSurface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  handScroll: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 6,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  handCardWrap: {
    marginHorizontal: 1,
  },
  bottomControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  mediaControlGroup: {
    flexDirection: 'row',
    gap: 10,
  },
  controlCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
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
