import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  BiscaAssoDenariRule,
  BOT_DIFFICULTY_LABELS,
  BotDifficulty,
  DeckStyle,
  GameType,
  RoomPublicState,
  RoomSettings,
} from '@bisca/shared';
import { GAME_LIST, GAMES_META } from '../../lib/gameRules';
import { P2PStatus } from '../../p2p/useP2PSession';
import { COLORS, RADIUS } from '../../theme/tokens';
import { useResponsiveLayout } from '../../theme/useResponsiveLayout';

interface RoomLobbyProps {
  room: RoomPublicState;
  myPlayerId: string;
  p2pStatus: P2PStatus;
  connectedPeersCount: number;
  deckStyle: DeckStyle;
  onChangeDeckStyle: (style: DeckStyle) => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onAddBot: (difficulty?: BotDifficulty) => void;
  onSetBotDifficulty: (botId: string, difficulty: BotDifficulty) => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
  audioEnabled: boolean;
  videoEnabled: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
}

const DIFFICULTIES: BotDifficulty[] = ['easy', 'medium', 'expert'];

function getDiffAccent(diff: BotDifficulty): string {
  if (diff === 'expert') return COLORS.botExpert;
  if (diff === 'easy') return COLORS.botEasy;
  return COLORS.botMedium;
}

function getStatusInfo(status: P2PStatus, peerCount: number): { label: string; color: string } {
  switch (status) {
    case 'connected-p2p':
      return {
        label: peerCount > 0 ? `P2P Connesso (${peerCount})` : 'P2P Connesso',
        color: COLORS.success,
      };
    case 'signaling-online':
      return { label: 'Tavolo aperto agli amici', color: COLORS.info };
    case 'connecting-host':
      return { label: 'Connessione Host...', color: COLORS.gold };
    case 'reconnecting':
      return { label: 'Riconnessione P2P...', color: COLORS.danger };
    case 'offline-ready':
    default:
      return { label: 'Modalità Offline / Host', color: COLORS.gold };
  }
}

export const RoomLobby: React.FC<RoomLobbyProps> = ({
  room,
  myPlayerId,
  p2pStatus,
  connectedPeersCount,
  deckStyle,
  onChangeDeckStyle,
  onUpdateSettings,
  onAddBot,
  onSetBotDifficulty,
  onRemoveBot,
  onStartGame,
  onLeave,
  audioEnabled,
  videoEnabled,
  onToggleAudio,
  onToggleVideo,
}) => {
  const [copied, setCopied] = useState(false);
  const { isLandscape } = useResponsiveLayout();
  const isHost = room.hostId === myPlayerId;
  const activeMeta = GAMES_META[room.settings.gameType];
  const { variants } = room.settings;
  const statusInfo = getStatusInfo(p2pStatus, connectedPeersCount);

  const isTableFull = room.players.length === variants.maxPlayers;
  const canStart =
    isTableFull && activeMeta.allowedCounts.includes(variants.maxPlayers);
  const assoRule: BiscaAssoDenariRule = variants.biscaAssoDenariRule ?? 'highest';
  const emptySeatsCount = Math.max(0, variants.maxPlayers - room.players.length);

  const handleCopyCode = async () => {
    await Clipboard.setStringAsync(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShareInvite = async () => {
    const deepLink = `biscaonline://room/${room.code}`;
    try {
      await Share.share({
        message: `Vieni al mio tavolo di ${activeMeta.title} su Bisca Online! Codice stanza P2P: ${room.code}\n${deepLink}`,
      });
    } catch {
      // cancelled
    }
  };

  const selectGame = (gameType: GameType) => {
    if (!isHost) return;
    const meta = GAMES_META[gameType];
    let nextMax = variants.maxPlayers;
    if (!meta.allowedCounts.includes(nextMax)) {
      nextMax = meta.allowedCounts[0];
    }
    onUpdateSettings({
      gameType,
      variants: { ...variants, maxPlayers: nextMax },
    });
    onChangeDeckStyle(meta.defaultDeckStyle);
  };

  const updateVariant = (patch: Partial<RoomSettings['variants']>) => {
    if (!isHost) return;
    onUpdateSettings({
      ...room.settings,
      variants: { ...variants, ...patch },
    });
  };

  const seatsColumn = (
    <View style={styles.colStack}>
      {/* Compact Room Code Strip */}
      <View style={styles.codeStrip}>
        <View style={styles.codeLeft}>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: statusInfo.color }]} />
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
          <Text style={styles.codeBig}>{room.code}</Text>
        </View>

        <View style={styles.codeBtnCol}>
          <Pressable style={styles.codeIconBtn} onPress={handleCopyCode}>
            <Ionicons
              name={copied ? 'checkmark' : 'copy-outline'}
              size={15}
              color={COLORS.goldBright}
            />
            <Text style={styles.codeIconBtnText}>{copied ? 'Copiato' : 'Copia'}</Text>
          </Pressable>
          <Pressable style={styles.codeIconBtn} onPress={handleShareInvite}>
            <Ionicons name="share-social-outline" size={15} color={COLORS.goldBright} />
            <Text style={styles.codeIconBtnText}>Invita</Text>
          </Pressable>
        </View>
      </View>

      {/* Seats & Bots */}
      <View style={styles.block}>
        <Text style={styles.blockTitle}>
          Sedute al Tavolo ({room.players.length}/{variants.maxPlayers})
        </Text>

        <View style={styles.seatsList}>
          {room.players.map((p) => {
            const currentDiff: BotDifficulty = p.botDifficulty ?? 'medium';
            return (
              <View key={p.id} style={styles.seatCard}>
                <View style={styles.seatTop}>
                  <View style={[styles.seatAvatar, { backgroundColor: p.avatarColor }]}>
                    <Text style={styles.seatAvatarText}>{p.avatarIcon}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.seatName} numberOfLines={1}>
                      {p.nickname}
                      {p.id === myPlayerId ? ' (Tu)' : ''}
                    </Text>
                    <Text style={styles.seatSub}>
                      {p.isHost
                        ? 'Host del tavolo'
                        : p.isBot
                          ? BOT_DIFFICULTY_LABELS[currentDiff].description
                          : p.connected
                            ? 'Amico connesso'
                            : 'Riconnessione...'}
                      {p.team !== undefined ? ` · Sq. ${p.team + 1}` : ''}
                    </Text>
                  </View>
                  {isHost && p.isBot && (
                    <Pressable onPress={() => onRemoveBot(p.id)} hitSlop={8}>
                      <Ionicons name="close-circle" size={20} color={COLORS.textMuted} />
                    </Pressable>
                  )}
                </View>

                {isHost && p.isBot && (
                  <View style={styles.diffRow}>
                    {DIFFICULTIES.map((diff) => {
                      const active = currentDiff === diff;
                      const accent = getDiffAccent(diff);
                      return (
                        <Pressable
                          key={diff}
                          onPress={() => onSetBotDifficulty(p.id, diff)}
                          style={[
                            styles.diffPill,
                            active && {
                              backgroundColor: `${accent}22`,
                              borderColor: accent,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.diffPillText,
                              active && { color: accent },
                            ]}
                          >
                            {BOT_DIFFICULTY_LABELS[diff].label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}

          {/* Direct dashed empty seats for one-tap Bot adding */}
          {Array.from({ length: emptySeatsCount }, (_, idx) => (
            <Pressable
              key={`empty-${idx}`}
              disabled={!isHost}
              onPress={() => onAddBot()}
              style={styles.emptySeatSlot}
            >
              <Ionicons
                name={isHost ? 'add-circle-outline' : 'hourglass-outline'}
                size={18}
                color={isHost ? COLORS.gold : COLORS.textMuted}
              />
              <Text style={[styles.emptySeatText, isHost && { color: COLORS.goldBright }]}>
                {isHost
                  ? 'Posto libero · Tocca per aggiungere un Bot'
                  : 'In attesa di un altro giocatore...'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );

  const rulesColumn = (
    <View style={styles.colStack}>
      {/* Game Picker */}
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Gioco</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.gameStrip}
        >
          {GAME_LIST.map((g) => {
            const active = room.settings.gameType === g.id;
            return (
              <Pressable
                key={g.id}
                disabled={!isHost}
                onPress={() => selectGame(g.id)}
                style={[styles.gamePill, active && styles.gamePillActive]}
              >
                <Text style={[styles.gamePillTitle, active && { color: COLORS.goldBright }]}>
                  {g.shortTitle}
                </Text>
                <Text style={styles.gamePillSub}>{g.playersLabel}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Variants */}
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Regole e Mazzo</Text>

        <View style={styles.optionGroup}>
          <Text style={styles.optionLabel}>Giocatori</Text>
          <View style={styles.pillRow}>
            {activeMeta.allowedCounts.map((count) => {
              const active = variants.maxPlayers === count;
              return (
                <Pressable
                  key={count}
                  disabled={!isHost}
                  onPress={() => updateVariant({ maxPlayers: count })}
                  style={[styles.choicePill, active && styles.choicePillActive]}
                >
                  <Text
                    style={[styles.choicePillText, active && styles.choicePillTextActive]}
                  >
                    {count}
                    {count === 4 &&
                    ['briscola', 'scopa', 'tressette'].includes(room.settings.gameType)
                      ? ' (2v2)'
                      : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {room.settings.gameType === 'briscola' && (
          <View style={styles.optionGroup}>
            <Text style={styles.optionLabel}>Formato</Text>
            <View style={styles.pillRow}>
              {([1, 3] as const).map((bo) => {
                const active = (variants.briscolaBestOf ?? 1) === bo;
                return (
                  <Pressable
                    key={bo}
                    disabled={!isHost}
                    onPress={() => updateVariant({ briscolaBestOf: bo })}
                    style={[styles.choicePill, active && styles.choicePillActive]}
                  >
                    <Text
                      style={[styles.choicePillText, active && styles.choicePillTextActive]}
                    >
                      {bo === 1 ? 'Partita secca' : 'Al meglio di 3'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {room.settings.gameType === 'scopa' && (
          <View style={styles.optionGroup}>
            <Text style={styles.optionLabel}>Punteggio Vittoria</Text>
            <View style={styles.pillRow}>
              {([11, 21] as const).map((target) => {
                const active = (variants.scopaTargetScore ?? 11) === target;
                return (
                  <Pressable
                    key={target}
                    disabled={!isHost}
                    onPress={() => updateVariant({ scopaTargetScore: target })}
                    style={[styles.choicePill, active && styles.choicePillActive]}
                  >
                    <Text
                      style={[styles.choicePillText, active && styles.choicePillTextActive]}
                    >
                      {target} punti
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {room.settings.gameType === 'tressette' && (
          <View style={styles.optionGroup}>
            <Text style={styles.optionLabel}>Punteggio Vittoria</Text>
            <View style={styles.pillRow}>
              {([21, 31] as const).map((target) => {
                const active = (variants.tressetteTargetScore ?? 21) === target;
                return (
                  <Pressable
                    key={target}
                    disabled={!isHost}
                    onPress={() => updateVariant({ tressetteTargetScore: target })}
                    style={[styles.choicePill, active && styles.choicePillActive]}
                  >
                    <Text
                      style={[styles.choicePillText, active && styles.choicePillTextActive]}
                    >
                      {target} punti
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {room.settings.gameType === 'durak' && (
          <View style={styles.optionGroup}>
            <Text style={styles.optionLabel}>Mazzo Francese</Text>
            <View style={styles.pillRow}>
              {([36, 52] as const).map((sz) => {
                const active = (variants.durakDeckSize ?? 36) === sz;
                return (
                  <Pressable
                    key={sz}
                    disabled={!isHost}
                    onPress={() => updateVariant({ durakDeckSize: sz })}
                    style={[styles.choicePill, active && styles.choicePillActive]}
                  >
                    <Text
                      style={[styles.choicePillText, active && styles.choicePillTextActive]}
                    >
                      {sz} carte ({sz === 36 ? '6-A' : '2-A'})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {room.settings.gameType === 'bisca' && (
          <>
            <View style={styles.optionGroup}>
              <Text style={styles.optionLabel}>Asso di Denari (Ori)</Text>
              <View style={styles.pillRow}>
                <Pressable
                  disabled={!isHost}
                  onPress={() => updateVariant({ biscaAssoDenariRule: 'highest' })}
                  style={[
                    styles.choicePill,
                    assoRule === 'highest' && styles.choicePillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.choicePillText,
                      assoRule === 'highest' && styles.choicePillTextActive,
                    ]}
                  >
                    Più alta · Batte tutto
                  </Text>
                </Pressable>
                <Pressable
                  disabled={!isHost}
                  onPress={() => updateVariant({ biscaAssoDenariRule: 'lowest' })}
                  style={[
                    styles.choicePill,
                    assoRule === 'lowest' && styles.choicePillDanger,
                  ]}
                >
                  <Text
                    style={[
                      styles.choicePillText,
                      assoRule === 'lowest' && { color: '#FCA5A5' },
                    ]}
                  >
                    Più bassa · Perde
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.optionGroup}>
              <Text style={styles.optionLabel}>Carte Massime per Mano</Text>
              <View style={styles.pillRow}>
                {[5, 7, 9].map((maxC) => {
                  const active = (variants.biscaMaxCards ?? 5) === maxC;
                  return (
                    <Pressable
                      key={maxC}
                      disabled={!isHost}
                      onPress={() => updateVariant({ biscaMaxCards: maxC })}
                      style={[styles.choicePill, active && styles.choicePillActive]}
                    >
                      <Text
                        style={[styles.choicePillText, active && styles.choicePillTextActive]}
                      >
                        Fino a {maxC}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.optionGroup}>
              <Text style={styles.optionLabel}>Struttura Turni</Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'up-down', label: 'Salita e Discesa' },
                    { id: 'up-only', label: 'Solo Salita' },
                  ] as const
                ).map((pat) => {
                  const active = (variants.biscaPattern ?? 'up-down') === pat.id;
                  return (
                    <Pressable
                      key={pat.id}
                      disabled={!isHost}
                      onPress={() => updateVariant({ biscaPattern: pat.id })}
                      style={[styles.choicePill, active && styles.choicePillActive]}
                    >
                      <Text
                        style={[styles.choicePillText, active && styles.choicePillTextActive]}
                      >
                        {pat.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        )}

        <View style={styles.optionGroup}>
          <Text style={styles.optionLabel}>Stile Carte (personale)</Text>
          <View style={styles.pillRow}>
            {(
              [
                { id: 'trevigiane', label: 'Trevisane' },
                { id: 'francesi', label: 'Francesi' },
              ] as const
            ).map((ds) => {
              const active = deckStyle === ds.id;
              return (
                <Pressable
                  key={ds.id}
                  onPress={() => onChangeDeckStyle(ds.id)}
                  style={[styles.choicePill, active && styles.choicePillActive]}
                >
                  <Text
                    style={[styles.choicePillText, active && styles.choicePillTextActive]}
                  >
                    {ds.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      {/* Top Bar */}
      <View style={styles.topRow}>
        <Pressable onPress={onLeave} style={styles.backPill}>
          <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
          <Text style={styles.backPillText}>Home</Text>
        </Pressable>

        <View style={styles.mediaQuickRow}>
          <Pressable
            onPress={onToggleAudio}
            style={[styles.mediaBtn, audioEnabled && styles.mediaBtnOn]}
          >
            <Ionicons
              name={audioEnabled ? 'mic' : 'mic-off'}
              size={17}
              color={audioEnabled ? '#042214' : COLORS.textSecondary}
            />
          </Pressable>
          <Pressable
            onPress={onToggleVideo}
            style={[styles.mediaBtn, videoEnabled && styles.mediaBtnOn]}
          >
            <Ionicons
              name={videoEnabled ? 'videocam' : 'videocam-off'}
              size={17}
              color={videoEnabled ? '#042214' : COLORS.textSecondary}
            />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {isLandscape ? (
          <View style={styles.landscapeGrid}>
            <View style={{ flex: 1 }}>{seatsColumn}</View>
            <View style={{ flex: 1 }}>{rulesColumn}</View>
          </View>
        ) : (
          <View style={styles.portraitStack}>
            {seatsColumn}
            {rulesColumn}
          </View>
        )}
      </ScrollView>

      {/* Pinned Bottom Action Bar */}
      <View style={styles.footerBar}>
        {isHost ? (
          <Pressable
            onPress={onStartGame}
            disabled={!canStart}
            style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
          >
            <Ionicons
              name={canStart ? 'play' : 'hourglass-outline'}
              size={18}
              color="#1A1405"
            />
            <Text style={styles.startBtnText}>
              {canStart
                ? `Inizia ${activeMeta.shortTitle}`
                : `In attesa giocatori (${room.players.length}/${variants.maxPlayers})`}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.waitingBox}>
            <Text style={styles.waitingText}>
              {isTableFull
                ? `Tavolo completo! In attesa che l’Host avvii ${activeMeta.shortTitle}...`
                : `In attesa giocatori (${room.players.length}/${variants.maxPlayers})...`}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#06140E',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
  },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  backPillText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  mediaQuickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  mediaBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaBtnOn: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    paddingTop: 4,
  },
  portraitStack: {
    gap: 20,
  },
  landscapeGrid: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'flex-start',
  },
  colStack: {
    gap: 18,
  },
  codeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(15, 66, 45, 0.52)',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.34)',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  codeLeft: {
    gap: 3,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  codeBig: {
    color: COLORS.goldBright,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 5,
  },
  codeBtnCol: {
    gap: 6,
  },
  codeIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 20, 14, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.32)',
  },
  codeIconBtnText: {
    color: COLORS.goldBright,
    fontSize: 11.5,
    fontWeight: '800',
  },
  block: {
    gap: 10,
  },
  blockTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  seatsList: {
    gap: 8,
  },
  seatCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 12,
    gap: 9,
  },
  seatTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  seatAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatAvatarText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '800',
  },
  seatName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  seatSub: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    marginTop: 1,
  },
  diffRow: {
    flexDirection: 'row',
    gap: 6,
  },
  diffPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
  },
  diffPillText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  emptySeatSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: 'rgba(227, 182, 91, 0.30)',
    backgroundColor: 'rgba(227, 182, 91, 0.04)',
  },
  emptySeatText: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    fontWeight: '700',
  },
  gameStrip: {
    gap: 8,
  },
  gamePill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    minWidth: 92,
    alignItems: 'center',
  },
  gamePillActive: {
    backgroundColor: 'rgba(19, 68, 46, 0.88)',
    borderColor: COLORS.gold,
  },
  gamePillTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  gamePillSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  optionGroup: {
    gap: 6,
  },
  optionLabel: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  choicePill: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  choicePillActive: {
    backgroundColor: 'rgba(227, 182, 91, 0.16)',
    borderColor: COLORS.gold,
  },
  choicePillDanger: {
    backgroundColor: 'rgba(224, 85, 85, 0.16)',
    borderColor: COLORS.danger,
  },
  choicePillText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  choicePillTextActive: {
    color: COLORS.goldBright,
  },
  footerBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.07)',
    backgroundColor: '#06140E',
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 15,
    borderRadius: RADIUS.xl,
  },
  startBtnDisabled: {
    opacity: 0.45,
  },
  startBtnText: {
    color: '#1A1405',
    fontSize: 15.5,
    fontWeight: '900',
  },
  waitingBox: {
    paddingVertical: 13,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
  },
  waitingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
});
