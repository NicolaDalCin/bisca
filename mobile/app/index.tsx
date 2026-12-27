import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { io, Socket } from 'socket.io-client';
import { ClientToServerEvents, ServerToClientEvents } from '@bisca/shared';
import { GAME_LIST } from '../src/lib/gameRules';
import {
  getDefaultServerUrl,
  isLocalOrPlaceholderUrl,
  isValidCloudServerUrl,
  loadPlayerProfile,
  LocalPlayerProfile,
  savePlayerProfile,
} from '../src/lib/storage';
import { AVATAR_COLORS, AVATAR_ICONS, COLORS, RADIUS } from '../src/theme/tokens';
import { SuitSymbol } from '../src/components/cards/SuitSymbols';

function getServerHostLabel(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export default function HomeScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<LocalPlayerProfile | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [avatarIcon, setAvatarIcon] = useState(AVATAR_ICONS[0]);
  const [joinCode, setJoinCode] = useState('');
  const [serverUrl, setServerUrl] = useState(getDefaultServerUrl());
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasValidCloudServer = Boolean(serverUrl && isValidCloudServerUrl(serverUrl));

  useEffect(() => {
    loadPlayerProfile().then((p) => {
      setProfile(p);
      setNickname(p.nickname);
      setAvatarColor(p.avatarColor);
      setAvatarIcon(p.avatarIcon);
      setServerUrl(p.serverUrl);
    });
  }, []);

  const persistIdentity = async () => {
    const cleanName = nickname.trim();
    if (!cleanName) {
      setError('Inserisci prima il tuo nickname.');
      return null;
    }
    const cleanUrl = serverUrl.trim().replace(/\/$/, '') || getDefaultServerUrl();
    const updated: LocalPlayerProfile = {
      ...(profile ?? {
        playerId: `pl-${Date.now()}`,
        deckStyle: 'trevigiane',
        soundMuted: false,
      }),
      nickname: cleanName,
      avatarColor,
      avatarIcon,
      serverUrl: cleanUrl,
    };
    setProfile(updated);
    await savePlayerProfile(updated);
    setError(null);
    return updated;
  };

  const ensureCloudServerConfigured = (): boolean => {
    const cleanUrl = serverUrl.trim().replace(/\/$/, '');
    if (!cleanUrl || isLocalOrPlaceholderUrl(cleanUrl) || !isValidCloudServerUrl(cleanUrl)) {
      const msg =
        'Serve un URL HTTPS pubblico del backend multiplayer (non indirizzi locali). Inseriscilo qui per creare o entrare nelle stanze.';
      setError(msg);
      setModalError(msg);
      setServerModalOpen(true);
      return false;
    }
    return true;
  };

  const handleCreateRoom = async () => {
    if (!ensureCloudServerConfigured()) return;
    const updated = await persistIdentity();
    if (!updated) return;

    setCreating(true);
    setError(null);

    const tempSocket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
      updated.serverUrl,
      {
        transports: ['websocket', 'polling'],
        timeout: 7000,
        reconnection: false,
      }
    );

    const cleanup = () => {
      tempSocket.removeAllListeners();
      tempSocket.disconnect();
    };

    tempSocket.on('connect', () => {
      tempSocket.emit(
        'room:create',
        {
          playerId: updated.playerId,
          nickname: updated.nickname,
          avatarColor: updated.avatarColor,
          avatarIcon: updated.avatarIcon,
        },
        (res) => {
          cleanup();
          setCreating(false);
          if (res.ok) {
            router.push(`/room/${res.roomCode}`);
          } else {
            setError(res.error);
          }
        }
      );
    });

    tempSocket.on('connect_error', () => {
      cleanup();
      setCreating(false);
      setError(
        `Server cloud non raggiungibile su ${updated.serverUrl}. Verifica che il backend HTTPS sia attivo o aggiorna l’URL dall’icona server in alto.`
      );
    });
  };

  const handleJoinRoom = async () => {
    if (!ensureCloudServerConfigured()) return;
    const updated = await persistIdentity();
    if (!updated) return;
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      setError('Inserisci un codice stanza valido (es. B7K4M).');
      return;
    }
    router.push(`/room/${code}`);
  };

  const handleSaveServerUrl = async () => {
    const clean = serverUrl.trim().replace(/\/$/, '');
    if (!clean || isLocalOrPlaceholderUrl(clean) || !isValidCloudServerUrl(clean)) {
      setModalError(
        'Inserisci un URL HTTPS pubblico valido (es. https://bisca-online-server.run.app). Gli indirizzi locali non funzionano sull’APK.'
      );
      return;
    }
    setServerUrl(clean);
    if (profile) {
      setProfile({ ...profile, serverUrl: clean });
    }
    await savePlayerProfile({ serverUrl: clean });
    setModalError(null);
    setServerModalOpen(false);
    setError(null);
  };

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
          {/* Header Brand */}
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              <View style={styles.brandEmblem}>
                <SuitSymbol suit="denari" size={28} />
              </View>
              <View>
                <Text style={styles.brandTitle}>Bisca Online</Text>
                <Text style={styles.brandSubtitle}>Il tavolo del bar, in tasca</Text>
              </View>
            </View>

            <Pressable
              onPress={() => {
                setModalError(null);
                setServerModalOpen(true);
              }}
              style={styles.gearBtn}
              accessibilityLabel="Impostazioni server"
            >
              <Ionicons name="server-outline" size={20} color={COLORS.gold} />
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              setModalError(null);
              setServerModalOpen(true);
            }}
            style={[
              styles.serverBanner,
              hasValidCloudServer ? styles.serverBannerOk : styles.serverBannerWarn,
            ]}
          >
            <Ionicons
              name={hasValidCloudServer ? 'cloud-done-outline' : 'cloud-offline-outline'}
              size={16}
              color={hasValidCloudServer ? COLORS.success : COLORS.gold}
            />
            <Text
              style={[
                styles.serverBannerText,
                { color: hasValidCloudServer ? COLORS.success : COLORS.gold },
              ]}
              numberOfLines={1}
            >
              {hasValidCloudServer
                ? `Server cloud: ${getServerHostLabel(serverUrl)}`
                : 'Server cloud non configurato — tocca per impostare URL HTTPS'}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={14}
              color={hasValidCloudServer ? COLORS.success : COLORS.gold}
            />
          </Pressable>

          {/* Identity Card */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Il tuo Profilo al Tavolo</Text>

            <View style={styles.profileRow}>
              <View style={[styles.avatarPreview, { backgroundColor: avatarColor }]}>
                <Text style={styles.avatarPreviewIcon}>{avatarIcon}</Text>
              </View>
              <TextInput
                value={nickname}
                onChangeText={setNickname}
                placeholder="Scegli il tuo nickname..."
                placeholderTextColor={COLORS.textMuted}
                maxLength={20}
                style={styles.input}
                autoCorrect={false}
              />
            </View>

            {/* Color Swatches */}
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

            {/* Symbol Picker */}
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
          </View>

          {/* Error Banner */}
          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={18} color={COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* Create / Join Room Actions */}
          <View style={styles.card}>
            <Pressable
              onPress={handleCreateRoom}
              disabled={creating}
              style={styles.primaryBtn}
            >
              {creating ? (
                <ActivityIndicator color="#1A1405" />
              ) : (
                <>
                  <Ionicons name="add-circle" size={20} color="#1A1405" />
                  <Text style={styles.primaryBtnText}>Crea Stanza Privata</Text>
                </>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>oppure entra con codice</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.joinRow}>
              <TextInput
                value={joinCode}
                onChangeText={(t) => setJoinCode(t.toUpperCase())}
                placeholder="CODICE (es. B7K4M)"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="characters"
                maxLength={6}
                style={[styles.input, styles.codeInput]}
              />
              <Pressable onPress={handleJoinRoom} style={styles.joinBtn}>
                <Text style={styles.joinBtnText}>Entra</Text>
                <Ionicons name="arrow-forward" size={16} color={COLORS.gold} />
              </Pressable>
            </View>
          </View>

          {/* Included Games Showcase */}
          <View style={styles.gamesSection}>
            <Text style={styles.gamesHeader}>5 Giochi Inclusi · Video & Voce P2P</Text>
            <View style={styles.gamesList}>
              {GAME_LIST.map((g) => (
                <View key={g.id} style={styles.gameRow}>
                  <View style={styles.gameDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gameRowTitle}>{g.title}</Text>
                    <Text style={styles.gameRowSub}>{g.subtitle}</Text>
                  </View>
                  <Text style={styles.gameRowPlayers}>{g.playersLabel}</Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Server URL Settings Modal */}
      <Modal
        visible={serverModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setServerModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Server Cloud Multiplayer (HTTPS)</Text>
            <Text style={styles.modalSub}>
              L’APK standalone si collega al backend Socket.io online tramite HTTPS, senza PC locale né Wi-Fi condiviso.
            </Text>
            <TextInput
              value={serverUrl}
              onChangeText={(txt) => {
                setServerUrl(txt);
                if (modalError) setModalError(null);
              }}
              placeholder="https://bisca-online-server.run.app"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.modalInput}
            />
            {modalError && (
              <Text style={styles.modalErrorText}>{modalError}</Text>
            )}
            <View style={styles.modalBtns}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => {
                  setModalError(null);
                  setServerModalOpen(false);
                }}
              >
                <Text style={styles.modalCancelText}>Annulla</Text>
              </Pressable>
              <Pressable style={styles.modalSaveBtn} onPress={handleSaveServerUrl}>
                <Text style={styles.modalSaveText}>Salva</Text>
              </Pressable>
            </View>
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
    padding: 18,
    paddingBottom: 40,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandEmblem: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.feltMid,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  brandSubtitle: {
    color: COLORS.gold,
    fontSize: 12.5,
    fontWeight: '600',
  },
  gearBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 16,
    gap: 12,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  profileRow: {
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
  input: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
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
    backgroundColor: COLORS.bgCard,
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(225, 82, 82, 0.4)',
    padding: 12,
  },
  errorText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 12.5,
    fontWeight: '600',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 15,
    borderRadius: RADIUS.lg,
  },
  primaryBtnText: {
    color: '#1A1405',
    fontSize: 16,
    fontWeight: '900',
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
    fontSize: 11.5,
    fontWeight: '600',
  },
  joinRow: {
    flexDirection: 'row',
    gap: 10,
  },
  codeInput: {
    letterSpacing: 3,
    fontWeight: '800',
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.feltMid,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  joinBtnText: {
    color: COLORS.gold,
    fontSize: 14.5,
    fontWeight: '800',
  },
  gamesSection: {
    backgroundColor: COLORS.feltDeep,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 16,
    gap: 10,
  },
  gamesHeader: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  gamesList: {
    gap: 10,
  },
  gameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gameDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.gold,
  },
  gameRowTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  gameRowSub: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
  },
  gameRowPlayers: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 12, 8, 0.82)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    color: COLORS.gold,
    fontSize: 17,
    fontWeight: '800',
  },
  modalSub: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  modalBtns: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgElevated,
  },
  modalCancelText: {
    color: COLORS.textSecondary,
    fontWeight: '700',
  },
  modalSaveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.gold,
  },
  modalSaveText: {
    color: '#1A1405',
    fontWeight: '800',
  },
  serverBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  serverBannerOk: {
    backgroundColor: COLORS.successSoft,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  serverBannerWarn: {
    backgroundColor: COLORS.goldSoft,
    borderColor: COLORS.borderStrong,
  },
  serverBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalInput: {
    width: '100%',
    backgroundColor: COLORS.bgSurface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '600',
  },
  modalErrorText: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
});
