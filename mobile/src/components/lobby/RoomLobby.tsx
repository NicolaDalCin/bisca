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
      return { label: 'P2P Pronto per amici', color: COLORS.info };
    case 'connecting-host':
      return { label: 'Connessione Host...', color: COLORS.gold };
    case 'reconnecting':
      return { label: 'Riconnessione P2P...', color: COLORS.danger };
    case 'offline-ready':
    default:
      return { label: 'Pronto Offline (Host)', color: COLORS.gold };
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

  const canStart = activeMeta.allowedCounts.includes(room.players.length as 2 | 3 | 4);
  const assoRule: BiscaAssoDenariRule = variants.biscaAssoDenariRule ?? 'highest';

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

  const leftColumn = (
    <View style={styles.colStack}>
      {/* Room Code Card */}
      <View style={styles.codeCard}>
        <View style={styles.codeHeaderRow}>
          <Text style={styles.codeEyebrow}>STANZA P2P</Text>
          <View style={styles.statusTag}>
            <View style={[styles.statusDot, { backgroundColor: statusInfo.color }]} />
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
        </View>
        <Text style={styles.codeBig}>{room.code}</Text>
        <View style={styles.codeActions}>
          <Pressable style={styles.codeBtn} onPress={handleCopyCode}>
            <Ionicons
              name={copied ? 'checkmark' : 'copy-outline'}
              size={14}
              color={COLORS.gold}
            />
            <Text style={styles.codeBtnText}>
              {copied ? 'Copiato' : 'Copia'}
            </Text>
          </Pressable>
          <Pressable style={styles.codeBtn} onPress={handleShareInvite}>
            <Ionicons name="share-social-outline" size={14} color={COLORS.gold} />
            <Text style={styles.codeBtnText}>Invita</Text>
          </Pressable>
        </View>
      </View>

      {/* Players & Bots with per-bot difficulty selector */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Tavolo ({room.players.length}/{variants.maxPlayers})
          </Text>
          {isHost && room.players.length < variants.maxPlayers && (
            <Pressable style={styles.addBotBtn} onPress={() => onAddBot()}>
              <Ionicons name="add" size={15} color="#1A1405" />
              <Text style={styles.addBotText}>Bot</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.playersCol}>
          {room.players.map((p) => {
            const currentDiff: BotDifficulty = p.botDifficulty ?? 'medium';
            return (
              <View key={p.id} style={styles.playerCard}>
                <View style={styles.playerTopRow}>
                  <View style={[styles.playerAvatar, { backgroundColor: p.avatarColor }]}>
                    <Text style={styles.playerAvatarText}>{p.avatarIcon}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {p.nickname}
                      {p.id === myPlayerId ? ' (Tu)' : ''}
                    </Text>
                    <Text style={styles.playerMeta}>
                      {p.isHost
                        ? 'Host'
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
                  <View style={styles.diffSegment}>
                    {DIFFICULTIES.map((diff) => {
                      const active = currentDiff === diff;
                      const accent = getDiffAccent(diff);
                      return (
                        <Pressable
                          key={diff}
                          onPress={() => onSetBotDifficulty(p.id, diff)}
                          style={[
                            styles.diffBtn,
                            active && {
                              backgroundColor: `${accent}26`,
                              borderColor: accent,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.diffBtnText,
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
        </View>
      </View>
    </View>
  );

  const rightColumn = (
    <View style={styles.colStack}>
      {/* Game Selector */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Gioco</Text>
        <View style={styles.gamesGrid}>
          {GAME_LIST.map((g) => {
            const active = room.settings.gameType === g.id;
            return (
              <Pressable
                key={g.id}
                disabled={!isHost}
                onPress={() => selectGame(g.id)}
                style={[styles.gamePill, active && styles.gamePillActive]}
              >
                <Text style={[styles.gamePillTitle, active && { color: COLORS.gold }]}>
                  {g.shortTitle}
                </Text>
                <Text style={styles.gamePillSub}>{g.playersLabel}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Variants */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Regole e Varianti</Text>

        <View style={styles.optionBlock}>
          <Text style={styles.optionLabel}>Giocatori</Text>
          <View style={styles.pillRow}>
            {activeMeta.allowedCounts.map((count) => (
              <Pressable
                key={count}
                disabled={!isHost}
                onPress={() => updateVariant({ maxPlayers: count })}
                style={[
                  styles.choicePill,
                  variants.maxPlayers === count && styles.choicePillActive,
                ]}
              >
                <Text
                  style={[
                    styles.choicePillText,
                    variants.maxPlayers === count && styles.choicePillTextActive,
                  ]}
                >
                  {count}{' '}
                  {count === 4 &&
                  ['briscola', 'scopa', 'tressette'].includes(room.settings.gameType)
                    ? '(2v2)'
                    : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {room.settings.gameType === 'briscola' && (
          <View style={styles.optionBlock}>
            <Text style={styles.optionLabel}>Formato</Text>
            <View style={styles.pillRow}>
              {([1, 3] as const).map((bo) => (
                <Pressable
                  key={bo}
                  disabled={!isHost}
                  onPress={() => updateVariant({ briscolaBestOf: bo })}
                  style={[
                    styles.choicePill,
                    (variants.briscolaBestOf ?? 1) === bo && styles.choicePillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.choicePillText,
                      (variants.briscolaBestOf ?? 1) === bo && styles.choicePillTextActive,
                    ]}
                  >
                    {bo === 1 ? 'Partita secca' : 'Al meglio di 3'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {room.settings.gameType === 'scopa' && (
          <View style={styles.optionBlock}>
            <Text style={styles.optionLabel}>Punteggio Vittoria</Text>
            <View style={styles.pillRow}>
              {([11, 21] as const).map((target) => (
                <Pressable
                  key={target}
                  disabled={!isHost}
                  onPress={() => updateVariant({ scopaTargetScore: target })}
                  style={[
                    styles.choicePill,
                    (variants.scopaTargetScore ?? 11) === target && styles.choicePillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.choicePillText,
                      (variants.scopaTargetScore ?? 11) === target &&
                        styles.choicePillTextActive,
                    ]}
                  >
                    {target} punti
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {room.settings.gameType === 'tressette' && (
          <View style={styles.optionBlock}>
            <Text style={styles.optionLabel}>Punteggio Vittoria</Text>
            <View style={styles.pillRow}>
              {([21, 31] as const).map((target) => (
                <Pressable
                  key={target}
                  disabled={!isHost}
                  onPress={() => updateVariant({ tressetteTargetScore: target })}
                  style={[
                    styles.choicePill,
                    (variants.tressetteTargetScore ?? 21) === target &&
                      styles.choicePillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.choicePillText,
                      (variants.tressetteTargetScore ?? 21) === target &&
                        styles.choicePillTextActive,
                    ]}
                  >
                    {target} punti
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {room.settings.gameType === 'durak' && (
          <View style={styles.optionBlock}>
            <Text style={styles.optionLabel}>Mazzo Francese</Text>
            <View style={styles.pillRow}>
              {([36, 52] as const).map((sz) => (
                <Pressable
                  key={sz}
                  disabled={!isHost}
                  onPress={() => updateVariant({ durakDeckSize: sz })}
                  style={[
                    styles.choicePill,
                    (variants.durakDeckSize ?? 36) === sz && styles.choicePillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.choicePillText,
                      (variants.durakDeckSize ?? 36) === sz && styles.choicePillTextActive,
                    ]}
                  >
                    {sz} carte ({sz === 36 ? '6-A' : '2-A'})
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {room.settings.gameType === 'bisca' && (
          <>
            <View style={styles.optionBlock}>
              <Text style={styles.optionLabel}>Regola Asso di Denari (Ori)</Text>
              <View style={styles.assoSwitchRow}>
                <Pressable
                  disabled={!isHost}
                  onPress={() => updateVariant({ biscaAssoDenariRule: 'highest' })}
                  style={[
                    styles.assoBtn,
                    assoRule === 'highest' && styles.assoBtnHighActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.assoBtnTitle,
                      assoRule === 'highest' && { color: COLORS.gold },
                    ]}
                  >
                    Più alta
                  </Text>
                  <Text style={styles.assoBtnSub}>Batte tutto</Text>
                </Pressable>
                <Pressable
                  disabled={!isHost}
                  onPress={() => updateVariant({ biscaAssoDenariRule: 'lowest' })}
                  style={[
                    styles.assoBtn,
                    assoRule === 'lowest' && styles.assoBtnLowActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.assoBtnTitle,
                      assoRule === 'lowest' && { color: '#FCA5A5' },
                    ]}
                  >
                    Più bassa
                  </Text>
                  <Text style={styles.assoBtnSub}>Perde da tutto</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.optionBlock}>
              <Text style={styles.optionLabel}>Carte Massime per Mano</Text>
              <View style={styles.pillRow}>
                {[5, 7, 9].map((maxC) => (
                  <Pressable
                    key={maxC}
                    disabled={!isHost}
                    onPress={() => updateVariant({ biscaMaxCards: maxC })}
                    style={[
                      styles.choicePill,
                      (variants.biscaMaxCards ?? 5) === maxC && styles.choicePillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        (variants.biscaMaxCards ?? 5) === maxC && styles.choicePillTextActive,
                      ]}
                    >
                      Fino a {maxC}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.optionBlock}>
              <Text style={styles.optionLabel}>Struttura Turni</Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'up-down', label: 'Salita e Discesa' },
                    { id: 'up-only', label: 'Solo Salita' },
                  ] as const
                ).map((pat) => (
                  <Pressable
                    key={pat.id}
                    disabled={!isHost}
                    onPress={() => updateVariant({ biscaPattern: pat.id })}
                    style={[
                      styles.choicePill,
                      (variants.biscaPattern ?? 'up-down') === pat.id &&
                        styles.choicePillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.choicePillText,
                        (variants.biscaPattern ?? 'up-down') === pat.id &&
                          styles.choicePillTextActive,
                      ]}
                    >
                      {pat.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        )}

        <View style={styles.optionBlock}>
          <Text style={styles.optionLabel}>Stile Carte (personale)</Text>
          <View style={styles.pillRow}>
            {(
              [
                { id: 'trevigiane', label: 'Trevigiane' },
                { id: 'francesi', label: 'Francesi' },
              ] as const
            ).map((ds) => (
              <Pressable
                key={ds.id}
                onPress={() => onChangeDeckStyle(ds.id)}
                style={[styles.choicePill, deckStyle === ds.id && styles.choicePillActive]}
              >
                <Text
                  style={[
                    styles.choicePillText,
                    deckStyle === ds.id && styles.choicePillTextActive,
                  ]}
                >
                  {ds.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      {/* Start CTA */}
      {isHost ? (
        <Pressable
          onPress={onStartGame}
          disabled={!canStart}
          style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
        >
          <Ionicons name="play" size={18} color="#1A1405" />
          <Text style={styles.startBtnText}>
            {canStart
              ? `Inizia ${activeMeta.shortTitle}`
              : `Servono ${activeMeta.playersLabel}`}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.waitingBox}>
          <Text style={styles.waitingText}>
            In attesa che l’Host avvii {activeMeta.shortTitle}...
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topRow}>
        <Pressable onPress={onLeave} style={styles.iconPill}>
          <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
          <Text style={styles.iconPillText}>Home</Text>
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

      {isLandscape ? (
        <View style={styles.landscapeGrid}>
          <View style={styles.landscapeCol}>{leftColumn}</View>
          <View style={styles.landscapeCol}>{rightColumn}</View>
        </View>
      ) : (
        <View style={styles.portraitStack}>
          {leftColumn}
          {rightColumn}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgOuter,
  },
  content: {
    padding: 14,
    paddingBottom: 32,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  iconPillText: {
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
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaBtnOn: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  portraitStack: {
    gap: 12,
  },
  landscapeGrid: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  landscapeCol: {
    flex: 1,
  },
  colStack: {
    gap: 12,
  },
  codeCard: {
    backgroundColor: COLORS.feltDeep,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 14,
    alignItems: 'center',
    gap: 4,
  },
  codeHeaderRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  codeEyebrow: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 17, 12, 0.55)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  codeBig: {
    color: COLORS.gold,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 7,
    marginVertical: 2,
  },
  codeActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 17, 12, 0.65)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  codeBtnText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  section: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 13,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '800',
  },
  addBotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.gold,
  },
  addBotText: {
    color: '#1A1405',
    fontSize: 12,
    fontWeight: '800',
  },
  playersCol: {
    gap: 8,
  },
  playerCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 8,
  },
  playerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerAvatarText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
  playerName: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  playerMeta: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  diffSegment: {
    flexDirection: 'row',
    gap: 6,
  },
  diffBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    backgroundColor: COLORS.bgSurface,
    alignItems: 'center',
  },
  diffBtnText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  gamesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  gamePill: {
    flexGrow: 1,
    minWidth: '30%',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
  },
  gamePillActive: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.feltMid,
  },
  gamePillTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  gamePillSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  optionBlock: {
    gap: 6,
  },
  optionLabel: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choicePill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  choicePillActive: {
    backgroundColor: COLORS.goldSoft,
    borderColor: COLORS.gold,
  },
  choicePillText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  choicePillTextActive: {
    color: COLORS.gold,
  },
  assoSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  assoBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
  },
  assoBtnHighActive: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.goldSoft,
  },
  assoBtnLowActive: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerSoft,
  },
  assoBtnTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  assoBtnSub: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    marginTop: 1,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 15,
    borderRadius: RADIUS.lg,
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
    padding: 14,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
  },
  waitingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
});
