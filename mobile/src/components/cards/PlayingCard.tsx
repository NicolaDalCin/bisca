import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Card, DeckStyle, getCardRankLabel, resolveVisualSuit } from '@bisca/shared';
import { COLORS } from '../../theme/tokens';
import { getSuitAccentColor } from './SuitSymbols';
import { getTrevigianeCardImage, TREVIGIANE_BACK } from './trevigianeAssets';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

// Authentic elongated Venetian Carte Trevisane proportions (~1 : 1.92)
const DIMENSIONS: Record<CardSize, { width: number; height: number; font: number }> = {
  xs: { width: 38, height: 73, font: 9 },
  sm: { width: 56, height: 108, font: 11.5 },
  md: { width: 72, height: 138, font: 13 },
  lg: { width: 86, height: 165, font: 15 },
};

export type CardSpecialBadge =
  | 'asso-high'
  | 'asso-low'
  | 'asso'
  | 'settebello'
  | 'rebello'
  | 'denari-glow'
  | null;

interface PlayingCardProps {
  card?: Card;
  deckStyle?: DeckStyle;
  size?: CardSize;
  faceDown?: boolean;
  playable?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  teammateHighlight?: boolean;
  dimmed?: boolean;
  specialBadge?: CardSpecialBadge;
  onPress?: () => void;
  rotated?: boolean;
  enterDelayMs?: number;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  size = 'md',
  faceDown = false,
  playable = false,
  selected = false,
  highlighted = false,
  teammateHighlight = false,
  dimmed = false,
  specialBadge = null,
  onPress,
  rotated = false,
  enterDelayMs = 0,
}) => {
  const dim = DIMENSIONS[size];
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: withSpring(selected ? -16 : 0, { damping: 16, stiffness: 220 }) },
      { scale: withSpring(scale.value, { damping: 16, stiffness: 260 }) },
      { rotate: rotated ? '90deg' : '0deg' },
    ],
  }));

  if (faceDown || !card) {
    const backBody = (
      <Animated.View
        entering={FadeInUp.delay(enterDelayMs).duration(190)}
        style={[
          styles.cardBase,
          styles.cardBack,
          { width: dim.width, height: dim.height },
          playable && styles.cardBackPlayable,
          animatedStyle,
        ]}
      >
        <View style={styles.faceClip}>
          <Image source={TREVIGIANE_BACK} style={styles.cardImage} resizeMode="stretch" />
          {playable && (
            <View style={styles.blindTapBadge}>
              <Text style={styles.blindTapBadgeText}>TOCCA</Text>
            </View>
          )}
        </View>
      </Animated.View>
    );

    if (!onPress) return backBody;

    return (
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          if (playable) scale.value = 0.94;
        }}
        onPressOut={() => {
          scale.value = 1;
        }}
        disabled={!playable}
        pointerEvents="auto"
        accessibilityRole="button"
        accessibilityLabel="Carta coperta, tocca per scoprirla e giocare"
      >
        {backBody}
      </Pressable>
    );
  }

  // Always render authentic Carte Trevigiane across all games
  const visualSuit = resolveVisualSuit(card.suit, 'trevigiane');
  const rankLabel = getCardRankLabel(card, 'trevigiane');
  const accentColor = getSuitAccentColor(visualSuit);
  const imageSource = getTrevigianeCardImage(visualSuit, card.rank);

  const isAssoHigh = specialBadge === 'asso-high';
  const isAssoLow = specialBadge === 'asso-low';
  const isScopaAsso = specialBadge === 'asso';
  const isReBello = specialBadge === 'rebello';
  const isDenariGlow = specialBadge === 'denari-glow';
  const isSettebello =
    specialBadge === 'settebello' || (visualSuit === 'denari' && card.rank === 7);

  const isGoldenGlow = isScopaAsso || isDenariGlow || isReBello || specialBadge === 'settebello';

  const borderColor = selected
    ? COLORS.goldBright
    : teammateHighlight
      ? '#38BDF8'
      : isScopaAsso
        ? '#F59E0B'
        : isAssoHigh || isDenariGlow || isReBello || specialBadge === 'settebello'
          ? COLORS.goldBright
          : isAssoLow
            ? COLORS.danger
            : highlighted
              ? COLORS.success
              : isSettebello
                ? COLORS.gold
                : '#E5DEC9';

  const borderWidth =
    selected || highlighted || teammateHighlight || isAssoHigh || isAssoLow || isGoldenGlow
      ? 2.8
      : 1.2;

  const chipInfo: { label: string; bg: string; color: string } | null = isAssoHigh
    ? { label: 'MAX', bg: COLORS.gold, color: '#1A1405' }
    : isAssoLow
      ? { label: 'ZERO', bg: COLORS.danger, color: '#FFF' }
      : isScopaAsso
        ? { label: 'ASSO!', bg: '#F59E0B', color: '#1A1405' }
        : isReBello
          ? { label: 'RE BELLO', bg: COLORS.goldBright, color: '#1A1405' }
          : specialBadge === 'settebello'
            ? { label: '7♦', bg: COLORS.goldBright, color: '#1A1405' }
            : null;

  const cardBody = (
    <Animated.View
      entering={FadeInUp.delay(enterDelayMs).duration(190)}
      style={[
        styles.cardBase,
        {
          width: dim.width,
          height: dim.height,
          borderColor,
          borderWidth,
          opacity: dimmed ? 0.42 : 1,
        },
        playable && styles.cardPlayableShadow,
        isGoldenGlow && styles.cardGoldenGlow,
        animatedStyle,
      ]}
    >
      <View style={styles.faceClip}>
        {imageSource ? (
          <Image source={imageSource} style={styles.cardImage} resizeMode="stretch" />
        ) : null}

        {/* Subtle crisp top-left rank pill so every card value is instant to read even on small phones */}
        <View style={[styles.rankTag, size === 'xs' && styles.rankTagXs]}>
          <Text
            style={[
              styles.rankTagText,
              { fontSize: dim.font, color: accentColor, lineHeight: dim.font + 1 },
            ]}
          >
            {rankLabel}
          </Text>
        </View>

        {/* Special badge chip (ASSO!, MAX/ZERO, RE BELLO, 7♦) */}
        {chipInfo && size !== 'xs' && (
          <View style={[styles.specialChip, { backgroundColor: chipInfo.bg }]}>
            <Text style={[styles.specialChipText, { color: chipInfo.color }]}>
              {chipInfo.label}
            </Text>
          </View>
        )}
      </View>
    </Animated.View>
  );

  if (!onPress) return cardBody;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (playable) scale.value = 0.94;
      }}
      onPressOut={() => {
        scale.value = 1;
      }}
      disabled={!playable}
      accessibilityRole="button"
      accessibilityLabel={`${rankLabel} di ${visualSuit}`}
    >
      {cardBody}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  cardBase: {
    borderRadius: 9,
    backgroundColor: '#FFFDF7',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.42,
    shadowRadius: 6,
    elevation: 7,
  },
  cardPlayableShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 9,
  },
  cardGoldenGlow: {
    shadowColor: '#F59E0B',
    shadowOpacity: 0.85,
    shadowRadius: 12,
    elevation: 13,
  },
  faceClip: {
    flex: 1,
    borderRadius: 7.5,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#FFFDF7',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardBack: {
    backgroundColor: '#3B3F46',
    borderWidth: 1.5,
    borderColor: '#D6C7A3',
  },
  cardBackPlayable: {
    borderWidth: 2.5,
    borderColor: COLORS.goldBright,
    shadowColor: COLORS.gold,
    shadowOpacity: 0.65,
    shadowRadius: 10,
    elevation: 11,
  },
  blindTapBadge: {
    position: 'absolute',
    bottom: 6,
    left: 4,
    right: 4,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: 'rgba(227, 182, 91, 0.94)',
    alignItems: 'center',
  },
  blindTapBadgeText: {
    color: '#1A1405',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  rankTag: {
    position: 'absolute',
    top: 2,
    left: 2,
    paddingHorizontal: 3.5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 253, 247, 0.90)',
    borderWidth: 0.6,
    borderColor: 'rgba(26, 33, 30, 0.16)',
  },
  rankTagXs: {
    top: 1,
    left: 1,
    paddingHorizontal: 2.5,
    paddingVertical: 0.5,
  },
  rankTagText: {
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  specialChip: {
    position: 'absolute',
    bottom: 3,
    right: 3,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  specialChipText: {
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});
