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
import { DeckStyle, GameType, RoomPublicState, RoomSettings } from '@bisca/shared';
import { GAME_LIST, GAMES_META } from '../../lib/gameRules';
import { COLORS, RADIUS } from '../../theme/tokens';

interface RoomLobbyProps {
  room: RoomPublicState;
  myPlayerId: string;
  deckStyle: DeckStyle;
  onChangeDeckStyle: (style: DeckStyle) => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
  audioEnabled: boolean;
  videoEnabled: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
}

export const RoomLobby: React.FC<RoomLobbyProps> = ({
  room,
  myPlayerId,
  deckStyle,
  onChangeDeckStyle,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onLeave,
  audioEnabled,
  videoEnabled,
  onToggleAudio,
  onToggleVideo,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === myPlayerId;
  const activeMeta = GAMES_META[room.settings.gameType];
  const { variants } = room.settings;

  const canStart = activeMeta.allowedCounts.includes(room.players.length as 2 | 3 | 4);

  const handleCopyCode = async () => {
    await Clipboard.setStringAsync(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShareInvite = async () => {
    const deepLink = `biscaonline://room/${room.code}`;
    try {
      await Share.share({
        message: `Unisciti al mio tavolo di ${activeMeta.title} su Bisca Online! Codice stanza: ${room.code}\n${deepLink}`,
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
    // Auto-switch deck visual style when selecting Durak vs Italian games
    onChangeDeckStyle(meta.defaultDeckStyle);
  };

  const updateVariant = (patch: Partial<RoomSettings['variants']>) => {
    if (!isHost) return;
    onUpdateSettings({
      ...room.settings,
      variants: { ...variants, ...patch },
    });
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Room Code Banner */}
      <View style={styles.topRow}>
        <Pressable onPress={onLeave} style={styles.iconPill}>
          <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
          <Text style={styles.iconPillText}>Esci</Text>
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

      {/* Invite Card */}
      <View style={styles.codeCard}>
        <Text style={styles.codeEyebrow}>CODICE STANZA PRIVATA</Text>
        <Text style={styles.codeBig}>{room.code}</Text>
        <View style={styles.codeActions}>
          <Pressable style={styles.codeBtn} onPress={handleCopyCode}>
            <Ionicons
              name={copied ? 'checkmark' : 'copy-outline'}
              size={15}
              color={COLORS.gold}
            />
            <Text style={styles.codeBtnText}>
              {copied ? 'Copiato!' : 'Copia codice'}
            </Text>
          </Pressable>
          <Pressable style={styles.codeBtn} onPress={handleShareInvite}>
            <Ionicons name="share-social-outline" size={15} color={COLORS.gold} />
            <Text style={styles.codeBtnText}>Invita amici</Text>
          </Pressable>
        </View>
      </View>

      {/* Players at Table */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Al Tavolo ({room.players.length}/{variants.maxPlayers})
          </Text>
          {isHost && room.players.length < variants.maxPlayers && (
            <Pressable style={styles.addBotBtn} onPress={onAddBot}>
              <Ionicons name="hardware-chip-outline" size={14} color={COLORS.gold} />
              <Text style={styles.addBotText}>+ Aggiungi Bot</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.playersGrid}>
          {room.players.map((p) => (
            <View key={p.id} style={styles.playerChip}>
              <View style={[styles.playerAvatar, { backgroundColor: p.avatarColor }]}>
                <Text style={styles.playerAvatarText}>{p.avatarIcon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.playerName} numberOfLines={1}>
                  {p.nickname} {p.id === myPlayerId ? '(Tu)' : ''}
                </Text>
                <Text style={styles.playerMeta}>
                  {p.isHost
                    ? 'Host'
                    : p.isBot
                      ? 'Bot IA'
                      : p.connected
                        ? 'Pronto'
                        : 'Offline'}
                  {p.team !== undefined ? ` · Squadra ${p.team + 1}` : ''}
                </Text>
              </View>
              {isHost && p.isBot && (
                <Pressable onPress={() => onRemoveBot(p.id)} hitSlop={8}>
                  <Ionicons name="close-circle" size={20} color={COLORS.textMuted} />
                </Pressable>
              )}
            </View>
          ))}
        </View>
      </View>

      {/* Game Selector */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Scegli il Gioco</Text>
        <View style={styles.gamesCol}>
          {GAME_LIST.map((g) => {
            const active = room.settings.gameType === g.id;
            return (
              <Pressable
                key={g.id}
                disabled={!isHost}
                onPress={() => selectGame(g.id)}
                style={[styles.gameOption, active && styles.gameOptionActive]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.gameTitle, active && { color: COLORS.gold }]}>
                    {g.title}
                  </Text>
                  <Text style={styles.gameSubtitle}>{g.subtitle}</Text>
                </View>
                <Text style={styles.gamePlayersTag}>{g.playersLabel}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Variants & Deck Style */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Opzioni e Varianti</Text>

        {/* Max Players */}
        <View style={styles.optionBlock}>
          <Text style={styles.optionLabel}>Numero Giocatori</Text>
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
                  {count} {count === 4 && ['briscola', 'scopa', 'tressette'].includes(room.settings.gameType) ? '(2v2)' : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Game-specific variant controls */}
        {room.settings.gameType === 'briscola' && (
          <View style={styles.optionBlock}>
            <Text style={styles.optionLabel}>Formato Briscola</Text>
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
            <Text style={styles.optionLabel}>Punteggio Vittoria Scopa</Text>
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
                      (variants.scopaTargetScore ?? 11) === target && styles.choicePillTextActive,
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
            <Text style={styles.optionLabel}>Punteggio Vittoria Tressette</Text>
            <View style={styles.pillRow}>
              {([21, 31] as const).map((target) => (
                <Pressable
                  key={target}
                  disabled={!isHost}
                  onPress={() => updateVariant({ tressetteTargetScore: target })}
                  style={[
                    styles.choicePill,
                    (variants.tressetteTargetScore ?? 21) === target && styles.choicePillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.choicePillText,
                      (variants.tressetteTargetScore ?? 21) === target && styles.choicePillTextActive,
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
            <Text style={styles.optionLabel}>Mazzo Durak</Text>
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
                      (variants.biscaPattern ?? 'up-down') === pat.id && styles.choicePillActive,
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

        {/* Visual Deck Style Switcher (personal preference) */}
        <View style={styles.optionBlock}>
          <Text style={styles.optionLabel}>Stile Carte (personale)</Text>
          <View style={styles.pillRow}>
            {(
              [
                { id: 'trevigiane', label: 'Trevigiane (Coppe/Denari)' },
                { id: 'francesi', label: 'Francesi (♥ ♦ ♣ ♠)' },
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

      {/* Start Button */}
      <View style={styles.footer}>
        {isHost ? (
          <Pressable
            onPress={onStartGame}
            disabled={!canStart}
            style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
          >
            <Ionicons name="play" size={18} color="#1A1405" />
            <Text style={styles.startBtnText}>
              {canStart
                ? `Inizia ${activeMeta.title}`
                : `Servono ${activeMeta.playersLabel} giocatori`}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.waitingBox}>
            <Text style={styles.waitingText}>
              In attesa che l’host avvii {activeMeta.title}...
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgOuter,
  },
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 16,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
    width: 38,
    height: 38,
    borderRadius: 19,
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
  codeCard: {
    backgroundColor: COLORS.feltDeep,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  codeEyebrow: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  codeBig: {
    color: COLORS.gold,
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: 6,
  },
  codeActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 17, 12, 0.65)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  codeBtnText: {
    color: COLORS.gold,
    fontSize: 12.5,
    fontWeight: '700',
  },
  section: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 14,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  addBotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldSoft,
  },
  addBotText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  playersGrid: {
    gap: 8,
  },
  playerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  playerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerAvatarText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  playerName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  playerMeta: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
  },
  gamesCol: {
    gap: 8,
  },
  gameOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: 8,
  },
  gameOptionActive: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.feltMid,
  },
  gameTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  gameSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  gamePlayersTag: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  optionBlock: {
    gap: 6,
  },
  optionLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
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
    fontSize: 12.5,
    fontWeight: '700',
  },
  choicePillTextActive: {
    color: COLORS.gold,
  },
  footer: {
    marginTop: 4,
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
    fontSize: 16,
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
    fontSize: 13.5,
    fontWeight: '600',
  },
});
