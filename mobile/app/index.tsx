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
  Card,
  FrenchSuit,
  GameType,
  ItalianSuit,
} from '@bisca/shared';
import { PlayingCard } from '../src/components/cards/PlayingCard';
import { SuitSymbol } from '../src/components/cards/SuitSymbols';
import { FeltBackground } from '../src/components/table/FeltBackground';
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

const GAME_ICON_SUIT: Record<GameType, ItalianSuit | FrenchSuit> = {
  briscola: 'spade',
  briscola5: 'denari',
  scopa: 'denari',
  tressette: 'coppe',
  bisca: 'bastoni',
  durak: 'spades',
};

const TREVISANE_SHOWCASE: Card[] = [
  { id: 'show-1', suit: 'spade', rank: 3, deck: 'italian40' },
  { id: 'show-2', suit: 'denari', rank: 1, deck: 'italian40' },
  { id: 'show-3', suit: 'coppe', rank: 10, deck: 'italian40' },
];

const FRENCH_SHOWCASE: Card[] = [
  { id: 'fshow-1', suit: 'diamonds', rank: 10, deck: 'french36' },
  { id: 'fshow-2', suit: 'spades', rank: 14, deck: 'french36' },
  { id: 'fshow-3', suit: 'hearts', rank: 13, deck: 'french36' },
];

function getDiffAccent(diff: BotDifficulty): string {
  if (diff === 'expert') return COLORS.botExpert;
  if (diff === 'easy') return COLORS.botEasy;
  return COLORS.botMedium;
}

export default function HomeScreen() {
  const router = useRouter();
  const { isLandscape, isShortHeight } = useResponsiveLayout();
  const [profile, setProfile] = useState<LocalPlayerProfile | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [avatarIcon, setAvatarIcon] = useState(AVATAR_ICONS[0]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Quick Play Offline vs Bots
  const [selectedGame, setSelectedGame] = useState<GameType>('briscola');
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4 | 5>(2);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [assoRule, setAssoRule] = useState<BiscaAssoDenariRule>('highest');

  // P2P Join Modal
  const [joinModalOpen, setJoinModalOpen] = useState(false);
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
  const showcaseCards = selectedGame === 'durak' ? FRENCH_SHOWCASE : TREVISANE_SHOWCASE;
  const showcaseDeckStyle = selectedGame === 'durak' ? 'francesi' : 'trevigiane';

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
    setJoinModalOpen(false);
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

  const heroBanner = (
    <View style={[styles.heroCard, isShortHeight && styles.heroCardCompact]}>
      <FeltBackground />
      <View style={styles.heroContent}>
        <View style={styles.heroFan}>
          <View style={{ transform: [{ rotate: '-13deg' }, { translateY: 6 }], marginRight: -18 }}>
            <PlayingCard
              card={showcaseCards[0]}
              deckStyle={showcaseDeckStyle}
              size={isShortHeight ? 'xs' : 'sm'}
            />
          </View>
          <View style={{ zIndex: 3, transform: [{ translateY: -4 }] }}>
            <PlayingCard
              card={showcaseCards[1]}
              deckStyle={showcaseDeckStyle}
              size={isShortHeight ? 'xs' : 'sm'}
              specialBadge={
                selectedGame === 'bisca'
                  ? assoRule === 'highest'
                    ? 'asso-high'
                    : 'asso-low'
                  : null
              }
            />
          </View>
          <View style={{ transform: [{ rotate: '13deg' }, { translateY: 6 }], marginLeft: -18 }}>
            <PlayingCard
              card={showcaseCards[2]}
              deckStyle={showcaseDeckStyle}
              size={isShortHeight ? 'xs' : 'sm'}
            />
          </View>
        </View>

        <View style={styles.heroTextCol}>
          <Text style={styles.heroEyebrow}>
            {selectedGame === 'durak' ? 'MAZZO FRANCESE' : 'CARTE TREVISANE'}
          </Text>
          <Text style={styles.heroTitle}>{activeMeta.title}</Text>
          <Text style={styles.heroSubtitle} numberOfLines={2}>
            {activeMeta.subtitle}
          </Text>
        </View>
      </View>
    </View>
  );

  const controlsSection = (
    <View style={styles.controlsStack}>
      {/* Horizontal visual game tiles */}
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
              style={[styles.gameTile, active && styles.gameTileActive]}
            >
              <View style={[styles.gameTileIcon, active && styles.gameTileIconActive]}>
                <SuitSymbol suit={GAME_ICON_SUIT[g.id]} size={18} />
              </View>
              <Text style={[styles.gameTileTitle, active && { color: COLORS.goldBright }]}>
                {g.shortTitle}
              </Text>
              <Text style={styles.gameTileMeta}>{g.playersLabel}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Clean un-nested settings rows */}
      <View style={styles.settingBlock}>
        <Text style={styles.settingLabel}>Giocatori al tavolo</Text>
        <View style={styles.pillRow}>
          {activeMeta.allowedCounts.map((count) => {
            const active = maxPlayers === count;
            return (
              <Pressable
                key={count}
                onPress={() => setMaxPlayers(count)}
                style={[styles.choicePill, active && styles.choicePillActive]}
              >
                <Text style={[styles.choicePillText, active && styles.choicePillTextActive]}>
                  {count}{' '}
                  {count === 4 &&
                  ['briscola', 'scopa', 'tressette'].includes(selectedGame)
                    ? '(2 vs 2)'
                    : 'giocatori'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.settingBlock}>
        <Text style={styles.settingLabel}>Difficoltà Bot</Text>
        <View style={styles.pillRow}>
          {DIFFICULTIES.map((diff) => {
            const active = botDifficulty === diff;
            const accent = getDiffAccent(diff);
            return (
              <Pressable
                key={diff}
                onPress={() => setBotDifficulty(diff)}
                style={[
                  styles.choicePill,
                  active && { backgroundColor: `${accent}20`, borderColor: accent },
                ]}
              >
                <Text style={[styles.choicePillText, active && { color: accent }]}>
                  {BOT_DIFFICULTY_LABELS[diff].label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {selectedGame === 'bisca' && (
        <View style={styles.settingBlock}>
          <Text style={styles.settingLabel}>Asso di Denari (Ori)</Text>
          <View style={styles.pillRow}>
            <Pressable
              onPress={() => setAssoRule('highest')}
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
              onPress={() => setAssoRule('lowest')}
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
      )}

      {/* Primary Offline CTA */}
      <Pressable onPress={handleQuickPlayBots} style={styles.primaryCta}>
        <Ionicons name="play" size={19} color="#1A1405" />
        <Text style={styles.primaryCtaText}>
          Gioca Subito · {activeMeta.shortTitle}
        </Text>
      </Pressable>

      {/* Clean 2-button P2P Friends Row */}
      <View style={styles.p2pRow}>
        <Pressable onPress={handleCreateP2PRoom} style={styles.p2pBtn}>
          <Ionicons name="people-outline" size={17} color={COLORS.gold} />
          <Text style={styles.p2pBtnText}>Crea Tavolo P2P</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setError(null);
            setJoinModalOpen(true);
          }}
          style={styles.p2pBtn}
        >
          <Ionicons name="key-outline" size={17} color={COLORS.gold} />
          <Text style={styles.p2pBtnText}>Entra con Codice</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal Brand Header + Profile Pill */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.brandTitle}>Bisca Online</Text>
            <Text style={styles.brandCaption}>Tavolo di carte · Offline & P2P</Text>
          </View>

          <Pressable
            onPress={() => setProfileModalOpen(true)}
            style={styles.profilePill}
            accessibilityLabel="Modifica profilo"
          >
            <View style={[styles.profileDot, { backgroundColor: avatarColor }]}>
              <Text style={styles.profileDotIcon}>{avatarIcon}</Text>
            </View>
            <Text style={styles.profilePillName} numberOfLines={1}>
              {nickname.trim() || 'Profilo'}
            </Text>
            <Ionicons name="chevron-down" size={13} color={COLORS.textMuted} />
          </Pressable>
        </View>

        {isLandscape ? (
          <View style={styles.landscapeGrid}>
            <View style={{ flex: 0.9 }}>{heroBanner}</View>
            <View style={{ flex: 1.1 }}>{controlsSection}</View>
          </View>
        ) : (
          <View style={styles.portraitStack}>
            {heroBanner}
            {controlsSection}
          </View>
        )}
      </ScrollView>

      {/* Join P2P Room Modal */}
      <Modal
        visible={joinModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setJoinModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Entra al Tavolo P2P</Text>
              <Pressable onPress={() => setJoinModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={21} color={COLORS.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.modalSub}>
              Inserisci il codice a 5 lettere creato dal telefono dell’Host (nessun server richiesto).
            </Text>
            <TextInput
              value={joinCode}
              onChangeText={(t) => {
                setJoinCode(t.toUpperCase());
                if (error) setError(null);
              }}
              placeholder="ES. K7M4P"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              autoFocus
              maxLength={6}
              style={styles.codeInputLarge}
            />
            {error && <Text style={styles.errorText}>{error}</Text>}
            <Pressable style={styles.primaryCta} onPress={handleJoinP2PRoom}>
              <Text style={styles.primaryCtaText}>Connettiti al Tavolo</Text>
              <Ionicons name="arrow-forward" size={17} color="#1A1405" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Profile Modal */}
      <Modal
        visible={profileModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Il tuo Profilo</Text>
              <Pressable onPress={() => setProfileModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={21} color={COLORS.textMuted} />
              </Pressable>
            </View>

            <View style={styles.modalProfileRow}>
              <View style={[styles.avatarPreview, { backgroundColor: avatarColor }]}>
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

            <Pressable style={styles.primaryCta} onPress={handleSaveProfileModal}>
              <Text style={styles.primaryCtaText}>Salva Profilo</Text>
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
    backgroundColor: '#06140E',
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 18,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  brandCaption: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 5,
    paddingRight: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    maxWidth: 155,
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
    gap: 18,
  },
  landscapeGrid: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'flex-start',
  },
  heroCard: {
    borderRadius: RADIUS.xxl,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(227, 182, 91, 0.34)',
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  heroCardCompact: {
    paddingVertical: 12,
  },
  heroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  heroFan: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  heroTextCol: {
    flex: 1,
    gap: 4,
  },
  heroEyebrow: {
    color: COLORS.goldBright,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    color: 'rgba(244, 247, 244, 0.78)',
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  controlsStack: {
    gap: 16,
  },
  gameStrip: {
    gap: 9,
    paddingVertical: 2,
  },
  gameTile: {
    width: 96,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    gap: 4,
  },
  gameTileActive: {
    backgroundColor: 'rgba(19, 68, 46, 0.90)',
    borderColor: COLORS.gold,
  },
  gameTileIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(253, 248, 236, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  gameTileIconActive: {
    backgroundColor: '#FFF9EC',
  },
  gameTileTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  gameTileMeta: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  settingBlock: {
    gap: 7,
  },
  settingLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  choicePill: {
    flex: 1,
    paddingVertical: 11,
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
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 15,
    borderRadius: RADIUS.xl,
    marginTop: 4,
  },
  primaryCtaText: {
    color: '#1A1405',
    fontSize: 16,
    fontWeight: '900',
  },
  p2pRow: {
    flexDirection: 'row',
    gap: 10,
  },
  p2pBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: RADIUS.xl,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.28)',
  },
  p2pBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 12, 8, 0.84)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#0C2118',
    borderRadius: RADIUS.xxl,
    borderWidth: 1.2,
    borderColor: 'rgba(227, 182, 91, 0.42)',
    padding: 20,
    gap: 14,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    color: COLORS.goldBright,
    fontSize: 18,
    fontWeight: '900',
  },
  modalSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  codeInputLarge: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1.2,
    borderColor: 'rgba(227, 182, 91, 0.35)',
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    paddingHorizontal: 16,
    color: COLORS.goldBright,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 6,
    textAlign: 'center',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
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
  },
  avatarPreviewIcon: {
    color: '#FFF',
    fontSize: 22,
    fontWeight: '800',
  },
  modalInput: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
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
    borderColor: COLORS.goldBright,
    transform: [{ scale: 1.12 }],
  },
  iconChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  iconChipSelected: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.goldSoft,
  },
  iconChipText: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '800',
  },
});
