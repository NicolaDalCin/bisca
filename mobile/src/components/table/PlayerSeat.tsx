import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Player } from '@bisca/shared';
import { NativeRTCView } from '../../hooks/useWebRTC';
import { COLORS, RADIUS } from '../../theme/tokens';

interface PlayerSeatProps {
  player: Player;
  isMe?: boolean;
  isCurrentTurn: boolean;
  roleBadge?: string | null; // e.g., "Attacca", "Difende", "Mazziere", "Salvo!"
  cardCount?: number;
  scoreText?: string;
  bidText?: string;
  videoStream?: any | null;
  compact?: boolean;
}

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  player,
  isMe = false,
  isCurrentTurn,
  roleBadge,
  cardCount,
  scoreText,
  bidText,
  videoStream,
  compact = false,
}) => {
  const showVideo = Boolean(NativeRTCView && videoStream && player.mediaState.videoEnabled);
  const avatarSize = compact ? 46 : 56;
  const speakingActive = player.mediaState.audioEnabled && player.connected;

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
            borderRadius: showVideo ? 12 : avatarSize / 2,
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
          <Text style={[styles.avatarIcon, compact && { fontSize: 18 }]}>
            {player.avatarIcon || player.nickname[0]?.toUpperCase() || '?'}
          </Text>
        )}

        {/* Mic status dot */}
        {!player.isBot && (
          <View
            style={[
              styles.micBadge,
              {
                backgroundColor: player.mediaState.audioEnabled
                  ? COLORS.success
                  : 'rgba(6,17,12,0.85)',
              },
            ]}
          >
            <Ionicons
              name={player.mediaState.audioEnabled ? 'mic' : 'mic-off'}
              size={10}
              color={player.mediaState.audioEnabled ? '#042214' : COLORS.textMuted}
            />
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
              <Ionicons name="albums-outline" size={10} color={COLORS.textSecondary} />
              <Text style={styles.cardCountText}>{cardCount}</Text>
            </View>
          ) : null}
        </View>

        {bidText ? <Text style={styles.bidText}>{bidText}</Text> : null}

        {roleBadge ? (
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{roleBadge}</Text>
          </View>
        ) : !player.connected && !player.isBot ? (
          <Text style={styles.offlineText}>Riconnessione...</Text>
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
    paddingVertical: 7,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(9, 25, 18, 0.88)',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    maxWidth: 195,
  },
  containerCompact: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    maxWidth: 155,
  },
  turnActive: {
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(20, 48, 35, 0.96)',
  },
  disconnected: {
    opacity: 0.6,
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
    fontSize: 22,
    fontWeight: '700',
  },
  micBadge: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flexShrink: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  nickname: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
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
    gap: 6,
  },
  scoreText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  cardCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  cardCountText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  bidText: {
    color: COLORS.info,
    fontSize: 10,
    fontWeight: '600',
  },
  rolePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: COLORS.goldSoft,
  },
  roleText: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  offlineText: {
    color: COLORS.danger,
    fontSize: 10,
    fontWeight: '600',
  },
});
