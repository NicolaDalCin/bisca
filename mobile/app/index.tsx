import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  BiscaAssoDenariRule,
  BOT_DIFFICULTY_LABELS,
  BotDifficulty,
  GameType,
} from '@bisca/shared';
import { SuitSymbol } from '../src/components/cards/SuitSymbols';
import { GAME_LIST, GAMES_META } from '../src/lib/gameRules';
import {
  generateRoomCode,
  loadPlayerProfile,
  LocalPlayerProfile,
  savePlayerProfile,
} from '../src/lib/storage';
import { AVATAR_COLORS, AVATAR_ICONS, COLORS, RADIUS } from '../src/theme/tokens';
import { useResponsiveLayout } from '../src/theme/useResponsiveLayout';

const DIFFICULTIES: BotDifficulty[] = ['easy', 'medium', 'expert'];

function getDiffAccent(diff: BotDifficulty): string {
  if (diff === 'expert') return COLORS.botExpert;
  if (diff === 'easy') return COLORS.botEasy;
  return COLORS.botMedium;
}

export default function HomeScreen() {
  const router = useRouter();
  const { isLandscape } = useResponsiveLayout();
  const [profile, setProfile] = useState<LocalPlayerProfile | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [avatarIcon, setAvatarIcon] = useState(AVATAR_ICONS[0]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Quick Play Offline vs Bots
  const [selectedGame, setSelectedGame] = useState<GameType>('briscola');
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(2);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [assoRule, setAssoRule] = useState<BiscaAssoDenariRule>('highest');

  // P2P Friends Join
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPlayerProfile().then((p) => {
      setProfile(p);
      setNickname(p.nickname);
      setAvatarColor(p.avatarColor);
      setAvatarIcon(p.avatarIcon);
      setBotDifficulty(p.defaultBotDifficulty);
    });
  }, []);

  const activeMeta = GAMES_META[selectedGame];

  const handleSelectGame = (g: GameType) => {
    setSelectedGame(g);
    const meta = GAMES_META[g];
    if (!meta.allowedCounts.includes(maxPlayers)) {
      setMaxPlayers(meta.allowedCounts[0]);
    }
    setError(null);
  };

  const ensureProfileSaved = async () => {
    const cleanName = nickname.trim() || 'Giocatore';
    await savePlayerProfile({
      nickname: cleanName,
      avatarColor,
      avatarIcon,
      defaultBotDifficulty: botDifficulty,
    });
    if (profile) {
      setProfile({
        ...profile,
        nickname: cleanName,
        avatarColor,
        avatarIcon,
        defaultBotDifficulty: botDifficulty,
      });
    }
    setNickname(cleanName);
    return cleanName;
  };

  const handleQuickPlayBots = async () => {
    await ensureProfileSaved();
    const code = generateRoomCode();
    router.push({
      pathname: '/room/[code]',
      params: {
        code,
        mode: 'host',
        game: selectedGame,
        players: String(maxPlayers),
        botDifficulty,
        assoRule,
        autostart: '1',
      },
    });
  };

  const handleCreateP2PRoom = async () => {
    await ensureProfileSaved();
    const code = generateRoomCode();
    router.push({
      pathname: '/room/[code]',
      params: {
        code,
        mode: 'host',
        game: selectedGame,
        players: String(maxPlayers),
        botDifficulty,
        assoRule,
      },
    });
  };

  const handleJoinP2PRoom = async () => {
    const cleanCode = joinCode.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setError('Inserisci il codice stanza a 5 caratteri condiviso dal tuo amico.');
      return;
    }
    setError(null);
    await ensureProfileSaved();
    router.push({
      pathname: '/room/[code]',
      params: {
        code: cleanCode,
        mode: 'client',
      },
    });
  };

  const handleSaveProfileModal = async () => {
    await ensureProfileSaved();
    setProfileModalOpen(false);
  };

  const quickPlayCard = (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <Text style={styles.cardTitle}>Partita Rapida (Offline)</Text>
        <View style={styles.offlineBadge}>
          <Ionicons name="flash-outline" size={12} color={COLORS.gold} />
          <Text style={styles.offlineBadgeText}>Bot locali</Text>
        </View>
      </View>

      {/* Horizontal game picker */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.gameStrip}
      >
        {GAME_LIST.map((g) => {
          const active = selectedGame === g.id;
          return (
            <Pressable
              key={g.id}
              onPress={() => handleSelectGame(g.id)}
              style={[styles.gameTab, active && styles.gameTabActive]}
            >
              <Text style={[styles.gameTabTitle, active && { color: COLORS.gold }]}>
                {g.shortTitle}
              </Text>
              <Text style={styles.gameTabSub}>{g.playersLabel}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.gameDescription}>{activeMeta.subtitle}</Text>

      {/* Table size */}
      <View style={styles.selectorRow}>
        <Text style={styles.selectorLabel}>Tavolo</Text>
        <View style={styles.segmentGroup}>
          {activeMeta.allowedCounts.map((count) => {
            const active = maxPlayers === count;
            return (
              <Pressable
                key={count}
                onPress={() => setMaxPlayers(count)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text
                  style={[styles.segmentBtnText, active && { color: COLORS.gold }]}
                >
                  {count}{' '}
                  {count === 4 &&
                  ['briscola', 'scopa', 'tressette'].includes(selectedGame)
                    ? '(2v2)'
                    : 'g.'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Bot Difficulty */}
      <View style={styles.selectorRow}>
        <Text style={styles.selectorLabel}>Livello Bot</Text>
        <View style={styles.segmentGroup}>
          {DIFFICULTIES.map((diff) => {
            const active = botDifficulty === diff;
            const accent = getDiffAccent(diff);
            return (
              <Pressable
                key={diff}
                onPress={() => setBotDifficulty(diff)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: `${accent}22`, borderColor: accent },
                ]}
              >
                <Text style={[styles.segmentBtnText, active && { color: accent }]}>
                  {BOT_DIFFICULTY_LABELS[diff].label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Bisca Trevigiana Asso di Denari rule */}
      {selectedGame === 'bisca' && (
        <View style={styles.selectorRow}>
          <Text style={styles.selectorLabel}>Asso di Denari (Ori)</Text>
          <View style={styles.segmentGroup}>
            <Pressable
              onPress={() => setAssoRule('highest')}
              style={[
                styles.segmentBtn,
                assoRule === 'highest' && styles.segmentBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentBtnText,
                  assoRule === 'highest' && { color: COLORS.gold },
                ]}
              >
                Più alta (batte tutto)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setAssoRule('lowest')}
              style={[
                styles.segmentBtn,
                assoRule === 'lowest' && styles.segmentBtnDanger,
              ]}
            >
              <Text
                style={[
                  styles.segmentBtnText,
                  assoRule === 'lowest' && { color: '#FCA5A5' },
                ]}
              >
                Più bassa (perde)
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      <Pressable onPress={handleQuickPlayBots} style={styles.primaryBtn}>
        <Ionicons name="play" size={18} color="#1A1405" />
        <Text style={styles.primaryBtnText}>
          Gioca Subito · {activeMeta.shortTitle}
        </Text>
      </Pressable>
    </View>
  );

  const friendsP2PCard = (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <Text style={styles.cardTitle}>Tavolo con Amici (P2P)</Text>
        <View style={styles.p2pBadge}>
          <Ionicons name="phone-portrait-outline" size={12} color={COLORS.success} />
          <Text style={styles.p2pBadgeText}>Senza server</Text>
        </View>
      </View>

      <Text style={styles.cardHint}>
        Un telefono fa da Host e gestisce il tavolo (anche mescolando amici e bot con difficoltà diverse). Gli altri entrano inserendo il codice stanza.
      </Text>

      <Pressable onPress={handleCreateP2PRoom} style={styles.secondaryCtaBtn}>
        <Ionicons name="add-circle-outline" size={19} color={COLORS.gold} />
        <Text style={styles.secondaryCtaText}>Crea Stanza P2P (Host)</Text>
      </Pressable>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>oppure entra da un amico</Text>
        <View style={styles.dividerLine} />
      </View>

      <View style={styles.joinRow}>
        <TextInput
          value={joinCode}
          onChangeText={(t) => {
            setJoinCode(t.toUpperCase());
            if (error) setError(null);
          }}
          placeholder="CODICE (es. K7M4P)"
          placeholderTextColor={COLORS.textMuted}
          autoCapitalize="characters"
          maxLength={6}
          style={styles.codeInput}
        />
        <Pressable onPress={handleJoinP2PRoom} style={styles.joinBtn}>
          <Text style={styles.joinBtnText}>Entra</Text>
          <Ionicons name="arrow-forward" size={15} color={COLORS.gold} />
        </Pressable>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header Brand + Profile Pill */}
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              <View style={styles.brandEmblem}>
                <SuitSymbol suit="denari" size={28} />
              </View>
              <View>
                <Text style={styles.brandTitle}>Bisca Online</Text>
                <Text style={styles.brandSubtitle}>
                  Carte Trevigiane · Durak · P2P
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => setProfileModalOpen(true)}
              style={styles.profilePill}
              accessibilityLabel="Modifica profilo"
            >
              <View
                style={[styles.profileDot, { backgroundColor: avatarColor }]}
              >
                <Text style={styles.profileDotIcon}>{avatarIcon}</Text>
              </View>
              <Text style={styles.profilePillName} numberOfLines={1}>
                {nickname.trim() || 'Profilo'}
              </Text>
            </Pressable>
          </View>

          {isLandscape ? (
            <View style={styles.landscapeGrid}>
              <View style={{ flex: 1.15 }}>{quickPlayCard}</View>
              <View style={{ flex: 0.85 }}>{friendsP2PCard}</View>
            </View>
          ) : (
            <View style={styles.portraitStack}>
              {quickPlayCard}
              {friendsP2PCard}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Profile Modal */}
      <Modal
        visible={profileModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Il tuo Profilo al Tavolo</Text>
            <View style={styles.modalProfileRow}>
              <View
                style={[styles.avatarPreview, { backgroundColor: avatarColor }]}
              >
                <Text style={styles.avatarPreviewIcon}>{avatarIcon}</Text>
              </View>
              <TextInput
                value={nickname}
                onChangeText={setNickname}
                placeholder="Scegli il tuo nickname..."
                placeholderTextColor={COLORS.textMuted}
                maxLength={20}
                style={styles.modalInput}
                autoCorrect={false}
              />
            </View>

            <View style={styles.swatchRow}>
              {AVATAR_COLORS.map((col) => (
                <Pressable
                  key={col}
                  onPress={() => setAvatarColor(col)}
                  style={[
                    styles.colorSwatch,
                    { backgroundColor: col },
                    avatarColor === col && styles.swatchSelected,
                  ]}
                />
              ))}
            </View>

            <View style={styles.swatchRow}>
              {AVATAR_ICONS.map((icon) => (
                <Pressable
                  key={icon}
                  onPress={() => setAvatarIcon(icon)}
                  style={[
                    styles.iconChip,
                    avatarIcon === icon && styles.iconChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.iconChipText,
                      avatarIcon === icon && { color: COLORS.gold },
                    ]}
                  >
                    {icon}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable style={styles.primaryBtn} onPress={handleSaveProfileModal}>
              <Text style={styles.primaryBtnText}>Salva Profilo</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bgOuter,
  },
  container: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  brandEmblem: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: COLORS.feltMid,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  brandSubtitle: {
    color: COLORS.gold,
    fontSize: 11.5,
    fontWeight: '700',
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    maxWidth: 145,
  },
  profileDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileDotIcon: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  profilePillName: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  portraitStack: {
    gap: 14,
  },
  landscapeGrid: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
  },
  card: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 15,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldSoft,
  },
  offlineBadgeText: {
    color: COLORS.gold,
    fontSize: 10.5,
    fontWeight: '800',
  },
  p2pBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.successSoft,
  },
  p2pBadgeText: {
    color: COLORS.success,
    fontSize: 10.5,
    fontWeight: '800',
  },
  gameStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  gameTab: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    minWidth: 92,
    alignItems: 'center',
  },
  gameTabActive: {
    backgroundColor: COLORS.feltMid,
    borderColor: COLORS.gold,
  },
  gameTabTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  gameTabSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  gameDescription: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
  },
  selectorRow: {
    gap: 6,
  },
  selectorLabel: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  segmentGroup: {
    flexDirection: 'row',
    gap: 7,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.goldSoft,
    borderColor: COLORS.gold,
  },
  segmentBtnDanger: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: COLORS.danger,
  },
  segmentBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
    marginTop: 2,
  },
  primaryBtnText: {
    color: '#1A1405',
    fontSize: 15.5,
    fontWeight: '900',
  },
  cardHint: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  secondaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.feltMid,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingVertical: 13,
    borderRadius: RADIUS.lg,
  },
  secondaryCtaText: {
    color: COLORS.gold,
    fontSize: 14.5,
    fontWeight: '800',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.borderSubtle,
  },
  dividerText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  joinRow: {
    flexDirection: 'row',
    gap: 10,
  },
  codeInput: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: 2.5,
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  joinBtnText: {
    color: COLORS.gold,
    fontSize: 14,
    fontWeight: '800',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(224, 85, 85, 0.35)',
    padding: 10,
  },
  errorText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 12, 8, 0.84)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 18,
    gap: 13,
  },
  modalTitle: {
    color: COLORS.gold,
    fontSize: 17,
    fontWeight: '800',
  },
  modalProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarPreview: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
  },
  avatarPreviewIcon: {
    color: '#FFF',
    fontSize: 22,
    fontWeight: '800',
  },
  modalInput: {
    flex: 1,
    backgroundColor: COLORS.bgSurface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  swatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  colorSwatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelected: {
    borderColor: '#FFF',
    transform: [{ scale: 1.12 }],
  },
  iconChip: {
    flex: 1,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bgSurface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconChipSelected: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.goldSoft,
  },
  iconChipText: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '700',
  },
});
