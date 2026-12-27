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
  /** Public non-point status only (e.g., Bisca "Prese 1/2", Briscola a 5 "Asta 68" / "Passo", Durak "Salvo"). Never show live points. */
  statusText?: string;
  videoStream?: any | null;
  layout?: 'horizontal' | 'top-compact';
  dense?: boolean;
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
  statusText,
  videoStream,
  layout = 'horizontal',
  dense = false,
}) => {
  const showVideo = Boolean(NativeRTCView && videoStream && player.mediaState.videoEnabled);
  const isTopCompact = layout === 'top-compact';
  const avatarSize = isTopCompact ? (dense ? 34 : 38) : 40;
  const speakingActive = player.mediaState.audioEnabled && player.connected;
  const botDiff = player.isBot ? player.botDifficulty ?? 'medium' : undefined;

  const pulse = useSharedValue(1);
  useEffect(() => {
    if (isThinking) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(0.35, { duration: 460 }),
          withTiming(1, { duration: 460 })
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

  const avatarNode = (
    <View
      style={[
        styles.avatarFrame,
        {
          width: avatarSize,
          height: avatarSize,
          borderRadius: showVideo ? 10 : avatarSize / 2,
          borderColor: isCurrentTurn
            ? COLORS.goldBright
            : speakingActive
              ? COLORS.success
              : 'rgba(255,255,255,0.22)',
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
        <Text style={[styles.avatarIcon, dense && { fontSize: 14 }]}>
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
                : 'rgba(6, 17, 12, 0.88)',
            },
          ]}
        >
          <Ionicons
            name={player.mediaState.audioEnabled ? 'mic' : 'mic-off'}
            size={8.5}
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
          <Ionicons name="hardware-chip" size={8.5} color="#0A140F" />
        </View>
      )}
    </View>
  );

  if (isTopCompact) {
    return (
      <View
        style={[
          styles.topTile,
          dense && styles.topTileDense,
          isCurrentTurn && styles.turnActive,
          !player.connected && !player.isBot && styles.disconnected,
        ]}
      >
        {avatarNode}

        <View style={styles.vertNameRow}>
          {player.team !== undefined && (
            <View
              style={[
                styles.teamDot,
                { backgroundColor: player.team === 0 ? COLORS.gold : COLORS.info },
              ]}
            />
          )}
          <Text style={[styles.vertNickname, dense && { fontSize: 10 }]} numberOfLines={1}>
            {player.nickname}
          </Text>
        </View>

        <View style={styles.vertMetaRow}>
          {cardCount !== undefined && !isMe && (
            <View style={styles.cardCountPill}>
              <Ionicons name="albums-outline" size={8.5} color={COLORS.textSecondary} />
              <Text style={styles.cardCountText}>{cardCount}</Text>
            </View>
          )}
          {botDiff && (
            <Text style={[styles.botDiffMini, { color: getBotBadgeColor(botDiff) }]}>
              {BOT_DIFFICULTY_LABELS[botDiff].shortLabel}
            </Text>
          )}
        </View>

        {statusText ? (
          <Text style={styles.statusMini} numberOfLines={1}>
            {statusText}
          </Text>
        ) : null}

        {isThinking ? (
          <Animated.View style={[styles.thinkingPill, pulseStyle]}>
            <Text style={styles.thinkingText}>...</Text>
          </Animated.View>
        ) : roleBadge ? (
          <View style={styles.rolePill}>
            <Text style={styles.roleText} numberOfLines={1}>
              {roleBadge}
            </Text>
          </View>
        ) : !player.connected && !player.isBot ? (
          <Text style={styles.offlineText}>Offline</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.horizontalPill,
        isCurrentTurn && styles.turnActive,
        !player.connected && !player.isBot && styles.disconnected,
      ]}
    >
      {avatarNode}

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
          {cardCount !== undefined && !isMe && (
            <View style={styles.cardCountPill}>
              <Ionicons name="albums-outline" size={9} color={COLORS.textSecondary} />
              <Text style={styles.cardCountText}>{cardCount}</Text>
            </View>
          )}
          {botDiff && (
            <Text style={[styles.botDiffMini, { color: getBotBadgeColor(botDiff) }]}>
              {BOT_DIFFICULTY_LABELS[botDiff].shortLabel}
            </Text>
          )}
          {statusText ? <Text style={styles.statusText}>{statusText}</Text> : null}
        </View>

        {isThinking ? (
          <Animated.View style={[styles.thinkingPill, pulseStyle]}>
            <Text style={styles.thinkingText}>Sta pensando...</Text>
          </Animated.View>
        ) : roleBadge ? (
          <View style={[styles.rolePill, { alignSelf: 'flex-start' }]}>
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
  horizontalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    maxWidth: 215,
  },
  topTile: {
    flex: 1,
    maxWidth: 118,
    minWidth: 68,
    alignItems: 'center',
    gap: 2.5,
    paddingHorizontal: 5,
    paddingVertical: 6,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(6, 22, 15, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  topTileDense: {
    maxWidth: 94,
    minWidth: 60,
    paddingHorizontal: 3,
    paddingVertical: 5,
    gap: 2,
  },
  turnActive: {
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(17, 50, 35, 0.92)',
  },
  disconnected: {
    opacity: 0.55,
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
    fontSize: 16,
    fontWeight: '800',
  },
  cornerBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flexShrink: 1,
    gap: 1.5,
    paddingRight: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  vertNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    width: '100%',
    paddingHorizontal: 2,
  },
  nickname: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    maxWidth: 108,
  },
  vertNickname: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center',
    flexShrink: 1,
  },
  teamDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  vertMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  cardCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  cardCountText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '700',
  },
  botDiffMini: {
    fontSize: 8.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.2,
  },
  statusText: {
    color: COLORS.goldBright,
    fontSize: 10.5,
    fontWeight: '700',
  },
  statusMini: {
    color: COLORS.goldBright,
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
  },
  rolePill: {
    alignSelf: 'center',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldSoft,
  },
  roleText: {
    color: COLORS.goldBright,
    fontSize: 8,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  thinkingPill: {
    alignSelf: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(240, 106, 82, 0.22)',
  },
  thinkingText: {
    color: COLORS.botExpert,
    fontSize: 8.5,
    fontWeight: '800',
  },
  offlineText: {
    color: COLORS.danger,
    fontSize: 9,
    fontWeight: '700',
  },
});
