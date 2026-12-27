import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { DeckStyle } from '@bisca/shared';
import { RoomLobby } from '../../src/components/lobby/RoomLobby';
import { GameTable } from '../../src/components/table/GameTable';
import { useRoomSocket } from '../../src/hooks/useSocket';
import { useSoundAndHaptics } from '../../src/hooks/useSoundAndHaptics';
import { useWebRTC } from '../../src/hooks/useWebRTC';
import { GAMES_META } from '../../src/lib/gameRules';
import {
  loadPlayerProfile,
  LocalPlayerProfile,
  savePlayerProfile,
} from '../../src/lib/storage';
import { COLORS, RADIUS } from '../../src/theme/tokens';

export default function RoomScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code: string }>();
  const roomCode = (params.code ?? '').toString().toUpperCase();

  const [profile, setProfile] = useState<LocalPlayerProfile | null>(null);
  const [needsNickname, setNeedsNickname] = useState(false);
  const [tempNick, setTempNick] = useState('');
  const [deckStyle, setDeckStyle] = useState<DeckStyle>('trevigiane');
  const [soundMuted, setSoundMuted] = useState(false);

  useEffect(() => {
    loadPlayerProfile().then((loaded) => {
      setDeckStyle(loaded.deckStyle);
      setSoundMuted(loaded.soundMuted);
      if (!loaded.nickname.trim()) {
        setNeedsNickname(true);
      }
      setProfile(loaded);
    });
  }, []);

  const activeProfile = needsNickname ? null : profile;

  const {
    socketRef,
    connected,
    joining,
    room,
    gameView,
    errorMessage,
    clearError,
    updateSettings,
    addBot,
    removeBot,
    startGame,
    sendAction,
    rematch,
    returnToLobby,
    leaveRoom,
    emitMediaState,
  } = useRoomSocket(roomCode, activeProfile);

  // Automatically default visual deck to French when Durak starts (still toggleable manually)
  useEffect(() => {
    if (gameView) {
      const preferred = GAMES_META[gameView.gameType].defaultDeckStyle;
      if (gameView.gameType === 'durak') {
        setDeckStyle(preferred);
      }
    }
  }, [gameView?.gameType]);

  const {
    playSound,
    triggerCardHaptic,
    triggerCaptureHaptic,
    triggerScopaHaptic,
    triggerErrorHaptic,
  } = useSoundAndHaptics(soundMuted);

  useEffect(() => {
    if (errorMessage) {
      triggerErrorHaptic();
    }
  }, [errorMessage, triggerErrorHaptic]);

  const {
    localStream,
    remoteStreams,
    audioEnabled,
    videoEnabled,
    toggleAudio,
    toggleVideo,
    webrtcNotice,
    dismissNotice,
  } = useWebRTC({
    socketRef,
    roomCode,
    myPlayerId: activeProfile?.playerId ?? '',
    players: room?.players ?? [],
    onMediaStateChange: emitMediaState,
  });

  const handleConfirmQuickNick = async () => {
    const clean = tempNick.trim();
    if (!clean || !profile) return;
    const updated = { ...profile, nickname: clean };
    await savePlayerProfile({ nickname: clean });
    setProfile(updated);
    setNeedsNickname(false);
  };

  const handleDeckStyleChange = useCallback(async (next: DeckStyle) => {
    setDeckStyle(next);
    await savePlayerProfile({ deckStyle: next });
  }, []);

  const handleToggleDeckStyle = useCallback(() => {
    const next: DeckStyle = deckStyle === 'trevigiane' ? 'francesi' : 'trevigiane';
    handleDeckStyleChange(next);
  }, [deckStyle, handleDeckStyleChange]);

  const handleToggleMute = useCallback(async () => {
    const next = !soundMuted;
    setSoundMuted(next);
    await savePlayerProfile({ soundMuted: next });
  }, [soundMuted]);

  const handleLeave = useCallback(() => {
    leaveRoom();
    router.replace('/');
  }, [leaveRoom, router]);

  // Quick nickname prompt when entering directly via deep link (biscaonline://room/CODE)
  if (needsNickname) {
    return (
      <SafeAreaView style={styles.centerSafe}>
        <View style={styles.nickCard}>
          <Text style={styles.nickTitle}>Entra nella stanza #{roomCode}</Text>
          <Text style={styles.nickSub}>Scegli un nickname per sederti al tavolo</Text>
          <TextInput
            value={tempNick}
            onChangeText={setTempNick}
            placeholder="Il tuo nickname..."
            placeholderTextColor={COLORS.textMuted}
            maxLength={20}
            style={styles.nickInput}
            autoFocus
          />
          <Pressable style={styles.nickBtn} onPress={handleConfirmQuickNick}>
            <Text style={styles.nickBtnText}>Entra al tavolo</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!activeProfile || (joining && !room)) {
    return (
      <SafeAreaView style={styles.centerSafe}>
        <ActivityIndicator size="large" color={COLORS.gold} />
        <Text style={styles.loadingText}>Connessione alla stanza #{roomCode}...</Text>
        {errorMessage && (
          <View style={styles.errorStack}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable style={styles.backBtn} onPress={() => router.replace('/')}>
              <Text style={styles.backBtnText}>Torna alla Home</Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    );
  }

  if (!room) {
    return (
      <SafeAreaView style={styles.centerSafe}>
        <Ionicons name="alert-circle-outline" size={44} color={COLORS.danger} />
        <Text style={styles.errorTitle}>Stanza non disponibile</Text>
        <Text style={styles.errorText}>{errorMessage || 'Controlla il codice stanza.'}</Text>
        <Pressable style={styles.backBtn} onPress={() => router.replace('/')}>
          <Text style={styles.backBtnText}>Torna alla Home</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Connection / Error / WebRTC Notice Toast */}
      {(!connected || errorMessage || webrtcNotice) && (
        <Pressable
          onPress={() => {
            clearError();
            dismissNotice();
          }}
          style={[
            styles.toastBar,
            !connected
              ? styles.toastWarning
              : errorMessage
                ? styles.toastError
                : styles.toastInfo,
          ]}
        >
          <Text style={styles.toastText}>
            {!connected
              ? 'Connessione persa · Riconnessione automatica in corso...'
              : errorMessage || webrtcNotice}
          </Text>
          <Ionicons name="close" size={16} color={COLORS.textPrimary} />
        </Pressable>
      )}

      {room.status === 'playing' && gameView ? (
        <GameTable
          room={room}
          view={gameView}
          myPlayerId={activeProfile.playerId}
          deckStyle={deckStyle}
          onToggleDeckStyle={handleToggleDeckStyle}
          soundMuted={soundMuted}
          onToggleMute={handleToggleMute}
          audioEnabled={audioEnabled}
          videoEnabled={videoEnabled}
          onToggleAudio={toggleAudio}
          onToggleVideo={toggleVideo}
          localStream={localStream}
          remoteStreams={remoteStreams}
          onSendAction={sendAction}
          onRematch={rematch}
          onReturnLobby={returnToLobby}
          onLeave={handleLeave}
          onCardPlayFeedback={() => {
            triggerCardHaptic();
            playSound('card_play');
          }}
          onCaptureFeedback={() => {
            triggerCaptureHaptic();
            playSound('trick_win');
          }}
          onScopaFeedback={() => {
            triggerScopaHaptic();
            playSound('scopa');
          }}
          onTurnFeedback={() => {
            playSound('turn');
          }}
        />
      ) : (
        <RoomLobby
          room={room}
          myPlayerId={activeProfile.playerId}
          deckStyle={deckStyle}
          onChangeDeckStyle={handleDeckStyleChange}
          onUpdateSettings={updateSettings}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onLeave={handleLeave}
          audioEnabled={audioEnabled}
          videoEnabled={videoEnabled}
          onToggleAudio={toggleAudio}
          onToggleVideo={toggleVideo}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bgOuter,
  },
  centerSafe: {
    flex: 1,
    backgroundColor: COLORS.bgOuter,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  errorStack: {
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  errorTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    textAlign: 'center',
  },
  backBtn: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    marginTop: 4,
  },
  backBtnText: {
    color: '#1A1405',
    fontWeight: '800',
    fontSize: 14,
  },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toastWarning: {
    backgroundColor: '#7C4D12',
  },
  toastError: {
    backgroundColor: '#7F1D1D',
  },
  toastInfo: {
    backgroundColor: '#133C55',
  },
  toastText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  nickCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 20,
    gap: 12,
  },
  nickTitle: {
    color: COLORS.gold,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  nickSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  nickInput: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.textPrimary,
    fontSize: 15,
  },
  nickBtn: {
    backgroundColor: COLORS.gold,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  nickBtnText: {
    color: '#1A1405',
    fontSize: 15,
    fontWeight: '900',
  },
});
