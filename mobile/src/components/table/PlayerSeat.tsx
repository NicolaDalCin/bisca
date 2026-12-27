import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { BOT_DIFFICULTY_LABELS, BotDifficulty, Player } from '@bisca/shared';
import { NativeRTCView } from '../../p2p/webrtcNative';
import { COLORS, RADIUS } from '../../theme/tokens';

interface PlayerSeatProps {
  player: Player;
  isMe?: boolean;
  isCurrentTurn: boolean;
  isThinking?: boolean;
  roleBadge?: string | null;
  cardCount?: number;
  scoreText?: string;
  bidText?: string;
  videoStream?: any | null;
  compact?: boolean;
}

function getBotBadgeColor(diff?: BotDifficulty): string {
  if (diff === 'expert') return COLORS.botExpert;
  if (diff === 'easy') return COLORS.botEasy;
  return COLORS.botMedium;
}

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  player,
  isMe = false,
  isCurrentTurn,
  isThinking = false,
  roleBadge,
  cardCount,
  scoreText,
  bidText,
  videoStream,
  compact = false,
}) => {
  const showVideo = Boolean(NativeRTCView && videoStream && player.mediaState.videoEnabled);
  const avatarSize = compact ? 42 : 52;
  const speakingActive = player.mediaState.audioEnabled && player.connected;

  const pulse = useSharedValue(1);
  useEffect(() => {
    if (isThinking) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(0.35, { duration: 480 }),
          withTiming(1, { duration: 480 })
        ),
        -1,
        false
      );
    } else {
      pulse.value = 1;
    }
  }, [isThinking, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  const botDiff = player.isBot ? player.botDifficulty ?? 'medium' : undefined;

  return (
    <View
      style={[
        styles.container,
        compact && styles.containerCompact,
        isCurrentTurn && styles.turnActive,
        !player.connected && !player.isBot && styles.disconnected,
      ]}
    >
      {/* Video tile OR styled avatar */}
      <View
        style={[
          styles.avatarFrame,
          {
            width: avatarSize,
            height: avatarSize,
            borderRadius: showVideo ? 11 : avatarSize / 2,
            borderColor: isCurrentTurn
              ? COLORS.gold
              : speakingActive
                ? COLORS.success
                : COLORS.borderSubtle,
            borderWidth: isCurrentTurn || speakingActive ? 2.2 : 1.2,
            backgroundColor: player.avatarColor || COLORS.bgElevated,
          },
        ]}
      >
        {showVideo && NativeRTCView ? (
          <NativeRTCView
            streamURL={videoStream.toURL()}
            style={styles.rtcVideo}
            objectFit="cover"
            mirror={isMe}
          />
        ) : (
          <Text style={[styles.avatarIcon, compact && { fontSize: 17 }]}>
            {player.avatarIcon || player.nickname[0]?.toUpperCase() || '?'}
          </Text>
        )}

        {!player.isBot ? (
          <View
            style={[
              styles.cornerBadge,
              {
                backgroundColor: player.mediaState.audioEnabled
                  ? COLORS.success
                  : 'rgba(6,17,12,0.88)',
              },
            ]}
          >
            <Ionicons
              name={player.mediaState.audioEnabled ? 'mic' : 'mic-off'}
              size={9}
              color={player.mediaState.audioEnabled ? '#042214' : COLORS.textMuted}
            />
          </View>
        ) : (
          <View
            style={[
              styles.cornerBadge,
              { backgroundColor: getBotBadgeColor(botDiff) },
            ]}
          >
            <Ionicons name="hardware-chip" size={9} color="#0A140F" />
          </View>
        )}
      </View>

      {/* Info stack */}
      <View style={styles.infoCol}>
        <View style={styles.nameRow}>
          <Text style={styles.nickname} numberOfLines={1}>
            {player.nickname}
            {isMe ? ' (Tu)' : ''}
          </Text>
          {player.team !== undefined && (
            <View
              style={[
                styles.teamDot,
                { backgroundColor: player.team === 0 ? COLORS.gold : COLORS.info },
              ]}
            />
          )}
        </View>

        <View style={styles.metaRow}>
          {scoreText ? <Text style={styles.scoreText}>{scoreText}</Text> : null}
          {cardCount !== undefined && !isMe ? (
            <View style={styles.cardCountPill}>
              <Ionicons name="albums-outline" size={9} color={COLORS.textSecondary} />
              <Text style={styles.cardCountText}>{cardCount}</Text>
            </View>
          ) : null}
          {botDiff && (
            <Text style={[styles.botDiffText, { color: getBotBadgeColor(botDiff) }]}>
              {BOT_DIFFICULTY_LABELS[botDiff].shortLabel}
            </Text>
          )}
        </View>

        {bidText ? <Text style={styles.bidText}>{bidText}</Text> : null}

        {isThinking ? (
          <Animated.View style={[styles.thinkingPill, pulseStyle]}>
            <Text style={styles.thinkingText}>Sta pensando...</Text>
          </Animated.View>
        ) : roleBadge ? (
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{roleBadge}</Text>
          </View>
        ) : !player.connected && !player.isBot ? (
          <Text style={styles.offlineText}>Offline</Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(8, 22, 16, 0.90)',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    maxWidth: 196,
  },
  containerCompact: {
    paddingHorizontal: 7,
    paddingVertical: 5,
    gap: 6,
    maxWidth: 160,
  },
  turnActive: {
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(18, 46, 33, 0.95)',
  },
  disconnected: {
    opacity: 0.58,
  },
  avatarFrame: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  rtcVideo: {
    width: '100%',
    height: '100%',
  },
  avatarIcon: {
    color: '#FFF',
    fontSize: 21,
    fontWeight: '800',
  },
  cornerBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flexShrink: 1,
    gap: 1.5,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  nickname: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    maxWidth: 92,
  },
  teamDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  scoreText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '800',
  },
  cardCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  cardCountText: {
    color: COLORS.textSecondary,
    fontSize: 9.5,
    fontWeight: '700',
  },
  botDiffText: {
    fontSize: 9.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  bidText: {
    color: COLORS.info,
    fontSize: 10,
    fontWeight: '700',
  },
  rolePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: COLORS.goldSoft,
  },
  roleText: {
    color: COLORS.gold,
    fontSize: 8.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  thinkingPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(240, 106, 82, 0.2)',
  },
  thinkingText: {
    color: COLORS.botExpert,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  offlineText: {
    color: COLORS.danger,
    fontSize: 10,
    fontWeight: '700',
  },
});
