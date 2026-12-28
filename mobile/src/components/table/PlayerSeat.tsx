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
import { BOT_DIFFICULTY_LABELS, BotDifficulty, Card, Player } from '@bisca/shared';
import { NativeRTCView } from '../../p2p/webrtcNative';
import { COLORS, RADIUS } from '../../theme/tokens';
import { PlayingCard } from '../cards/PlayingCard';

interface PlayerSeatProps {
  player: Player;
  isMe?: boolean;
  isTeammate?: boolean;
  isCurrentTurn: boolean;
  isThinking?: boolean;
  eliminated?: boolean;
  roleBadge?: string | null;
  cardCount?: number;
  /** Bisca live lives count (e.g. 3, or 4 after +1 bonus) */
  livesCount?: number;
  /** Public non-point status only (e.g., Bisca "Prese 1/2", Briscola a 5 "Chiama 68" / "Passato", Durak "Salvo"). */
  statusText?: string;
  /** On Bisca 1-card blind round, displays this opponent's visible Trevisane card! */
  blindCard?: Card | null;
  videoStream?: any | null;
  layout?: 'horizontal' | 'top-compact';
  dense?: boolean;
  ultraDense?: boolean;
}

function getBotBadgeColor(diff?: BotDifficulty): string {
  if (diff === 'expert') return COLORS.botExpert;
  if (diff === 'easy') return COLORS.botEasy;
  return COLORS.botMedium;
}

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  player,
  isMe = false,
  isTeammate = false,
  isCurrentTurn,
  isThinking = false,
  eliminated = false,
  roleBadge,
  cardCount,
  livesCount,
  statusText,
  blindCard,
  videoStream,
  layout = 'horizontal',
  dense = false,
  ultraDense = false,
}) => {
  const showVideo = Boolean(NativeRTCView && videoStream && player.mediaState.videoEnabled);
  const isTopCompact = layout === 'top-compact';
  const avatarSize = isTopCompact ? (ultraDense ? 26 : dense ? 34 : 38) : 40;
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

  const avatarBorderColor = isCurrentTurn
    ? COLORS.goldBright
    : isTeammate
      ? '#38BDF8'
      : speakingActive
        ? COLORS.success
        : 'rgba(255,255,255,0.22)';

  const avatarNode = (
    <View
      style={[
        styles.avatarFrame,
        {
          width: avatarSize,
          height: avatarSize,
          borderRadius: showVideo ? 10 : avatarSize / 2,
          borderColor: avatarBorderColor,
          borderWidth: isCurrentTurn || isTeammate || speakingActive ? 2.3 : 1.2,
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
        <Text
          style={[
            styles.avatarIcon,
            dense && { fontSize: 14 },
            ultraDense && { fontSize: 11.5 },
          ]}
        >
          {player.avatarIcon || player.nickname[0]?.toUpperCase() || '?'}
        </Text>
      )}

      {!ultraDense &&
        (!player.isBot ? (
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
        ))}
    </View>
  );

  if (isTopCompact) {
    return (
      <View style={[styles.topSlotWrap, ultraDense && styles.topSlotWrapUltra]}>
        <View
          style={[
            styles.topTile,
            dense && styles.topTileDense,
            ultraDense && styles.topTileUltra,
            isTeammate && styles.teammateActive,
            isCurrentTurn && styles.turnActive,
            ((!player.connected && !player.isBot) || eliminated) && styles.disconnected,
          ]}
        >
          {isTeammate && (
            <View style={styles.teammateRibbon}>
              <Text style={styles.teammateRibbonText}>COMPAGNO</Text>
            </View>
          )}

          {avatarNode}

          <View style={styles.vertNameRow}>
            <Text
              style={[
                styles.vertNickname,
                dense && { fontSize: 10 },
                ultraDense && { fontSize: 9 },
              ]}
              numberOfLines={1}
            >
              {player.nickname}
            </Text>
          </View>

          <View style={styles.vertMetaRow}>
            {livesCount !== undefined && !eliminated && (
              <Text style={[styles.livesMini, ultraDense && { fontSize: 8.5 }]}>
                ❤️{livesCount}
              </Text>
            )}
            {cardCount !== undefined && !isMe && !eliminated && !ultraDense && (
              <View style={styles.cardCountPill}>
                <Ionicons name="albums-outline" size={8.5} color={COLORS.textSecondary} />
                <Text style={styles.cardCountText}>{cardCount}</Text>
              </View>
            )}
            {botDiff && !ultraDense && (
              <Text style={[styles.botDiffMini, { color: getBotBadgeColor(botDiff) }]}>
                {BOT_DIFFICULTY_LABELS[botDiff].shortLabel}
              </Text>
            )}
          </View>

          {eliminated ? (
            <Text style={styles.offlineText}>Eliminato</Text>
          ) : (
            <>
              {statusText ? (
                <Text
                  style={[styles.statusMini, ultraDense && { fontSize: 8.5 }]}
                  numberOfLines={1}
                >
                  {statusText}
                </Text>
              ) : null}

              {isThinking ? (
                <Animated.View style={[styles.thinkingPill, pulseStyle]}>
                  <Text style={styles.thinkingText}>...</Text>
                </Animated.View>
              ) : roleBadge ? (
                <View style={[styles.rolePill, ultraDense && styles.rolePillUltra]}>
                  <Text
                    style={[styles.roleText, ultraDense && { fontSize: 7.5 }]}
                    numberOfLines={1}
                  >
                    {roleBadge}
                  </Text>
                </View>
              ) : !player.connected && !player.isBot ? (
                <Text style={styles.offlineText}>Offline</Text>
              ) : null}
            </>
          )}
        </View>

        {/* Visible opponent card on Bisca 1-card blind round */}
        {blindCard && !eliminated && (
          <View style={styles.blindCardHolder}>
            <PlayingCard card={blindCard} size="xs" highlighted />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.horizontalSlotWrap}>
      <View
        style={[
          styles.horizontalPill,
          isTeammate && styles.teammateActive,
          isCurrentTurn && styles.turnActive,
          ((!player.connected && !player.isBot) || eliminated) && styles.disconnected,
        ]}
      >
        {avatarNode}

        <View style={styles.infoCol}>
          <View style={styles.nameRow}>
            <Text style={styles.nickname} numberOfLines={1}>
              {player.nickname}
              {isMe ? ' (Tu)' : ''}
            </Text>
            {isTeammate && (
              <View style={styles.teammateInlinePill}>
                <Text style={styles.teammateInlineText}>Compagno</Text>
              </View>
            )}
          </View>

          <View style={styles.metaRow}>
            {livesCount !== undefined && !eliminated && (
              <Text style={styles.livesInline}>
                {livesCount <= 5 ? '❤️'.repeat(livesCount) : `❤️×${livesCount}`}
              </Text>
            )}
            {cardCount !== undefined && !isMe && !eliminated && (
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

          {eliminated ? (
            <Text style={styles.offlineText}>Eliminato</Text>
          ) : isThinking ? (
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

      {blindCard && !eliminated && (
        <View style={styles.blindCardHolder}>
          <PlayingCard card={blindCard} size="xs" highlighted />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  topSlotWrap: {
    flex: 1,
    maxWidth: 118,
    minWidth: 62,
    alignItems: 'center',
    gap: 4,
  },
  topSlotWrapUltra: {
    flex: 0,
    width: '23.5%',
    maxWidth: 92,
    minWidth: 68,
    gap: 2,
  },
  horizontalSlotWrap: {
    alignItems: 'center',
    gap: 5,
  },
  blindCardHolder: {
    marginTop: 1,
  },
  horizontalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(6, 22, 15, 0.76)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    maxWidth: 235,
  },
  topTile: {
    width: '100%',
    alignItems: 'center',
    gap: 2.5,
    paddingHorizontal: 5,
    paddingVertical: 6,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(6, 22, 15, 0.74)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  topTileDense: {
    paddingHorizontal: 3,
    paddingVertical: 5,
    gap: 2,
  },
  topTileUltra: {
    paddingHorizontal: 3,
    paddingVertical: 3.5,
    borderRadius: RADIUS.md,
    gap: 1.5,
  },
  livesMini: {
    color: '#FCA5A5',
    fontSize: 9.5,
    fontWeight: '800',
  },
  livesInline: {
    color: '#FCA5A5',
    fontSize: 10.5,
    fontWeight: '800',
  },
  rolePillUltra: {
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  teammateActive: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(12, 46, 62, 0.86)',
  },
  turnActive: {
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(17, 50, 35, 0.94)',
  },
  disconnected: {
    opacity: 0.48,
  },
  teammateRibbon: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    backgroundColor: '#38BDF8',
    marginBottom: 1,
  },
  teammateRibbonText: {
    color: '#041C29',
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  teammateInlinePill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(56, 189, 248, 0.22)',
  },
  teammateInlineText: {
    color: '#7DD3FC',
    fontSize: 9,
    fontWeight: '800',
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
    gap: 5,
  },
  vertNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
    fontWeight: '800',
  },
});
