import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import {
  Card,
  DeckStyle,
  getCardRankLabel,
  resolveVisualSuit,
} from '@bisca/shared';
import { COLORS } from '../../theme/tokens';
import { CourtCrownBadge, getSuitAccentColor, SuitSymbol } from './SuitSymbols';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

const DIMENSIONS: Record<
  CardSize,
  { width: number; height: number; font: number; pip: number; center: number }
> = {
  xs: { width: 38, height: 56, font: 10, pip: 10, center: 18 },
  sm: { width: 56, height: 82, font: 12.5, pip: 12, center: 25 },
  md: { width: 72, height: 106, font: 15.5, pip: 14, center: 33 },
  lg: { width: 86, height: 126, font: 18, pip: 16, center: 40 },
};

interface PlayingCardProps {
  card?: Card;
  deckStyle: DeckStyle;
  size?: CardSize;
  faceDown?: boolean;
  playable?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  specialBadge?: 'asso-high' | 'asso-low' | 'settebello' | null;
  onPress?: () => void;
  rotated?: boolean;
  enterDelayMs?: number;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  deckStyle,
  size = 'md',
  faceDown = false,
  playable = false,
  selected = false,
  highlighted = false,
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
      { translateY: withSpring(selected ? -14 : 0, { damping: 16, stiffness: 220 }) },
      { scale: withSpring(scale.value, { damping: 16, stiffness: 260 }) },
      { rotate: rotated ? '90deg' : '0deg' },
    ],
  }));

  if (faceDown || !card) {
    return (
      <Animated.View
        entering={FadeInUp.delay(enterDelayMs).duration(200)}
        style={[
          styles.cardBase,
          styles.cardBack,
          { width: dim.width, height: dim.height },
          animatedStyle,
        ]}
      >
        <View style={styles.cardBackInner}>
          <Svg width="100%" height="100%" viewBox="0 0 60 90">
            <Defs>
              <Pattern id="trellis" width="12" height="12" patternUnits="userSpaceOnUse">
                <Path
                  d="M6 0 L12 6 L6 12 L0 6 Z"
                  fill="none"
                  stroke={COLORS.cardBackPattern}
                  strokeWidth="0.9"
                  opacity={0.44}
                />
              </Pattern>
            </Defs>
            <Rect x="2" y="2" width="56" height="86" rx="4" fill="url(#trellis)" />
            <Rect
              x="6"
              y="6"
              width="48"
              height="78"
              rx="3"
              fill="none"
              stroke={COLORS.cardBackPattern}
              strokeWidth="1.2"
              opacity={0.78}
            />
          </Svg>
        </View>
      </Animated.View>
    );
  }

  const visualSuit = resolveVisualSuit(card.suit, deckStyle);
  const rankLabel = getCardRankLabel(card, deckStyle);
  const accentColor = getSuitAccentColor(visualSuit);
  const isSettebello = specialBadge === 'settebello' || (card.suit === 'denari' && card.rank === 7 && specialBadge === null);
  const isAssoHigh = specialBadge === 'asso-high';
  const isAssoLow = specialBadge === 'asso-low';
  const isCourt = ['F', 'C', 'R', 'J', 'Q', 'K'].includes(rankLabel);

  const borderColor = selected
    ? COLORS.goldBright
    : isAssoHigh
      ? COLORS.gold
      : isAssoLow
        ? COLORS.danger
        : highlighted
          ? COLORS.success
          : isSettebello
            ? COLORS.goldDim
            : COLORS.cardPaperBorder;

  const cardBody = (
    <Animated.View
      entering={FadeInUp.delay(enterDelayMs).duration(200)}
      style={[
        styles.cardBase,
        {
          width: dim.width,
          height: dim.height,
          borderColor,
          borderWidth: selected || highlighted || isAssoHigh || isAssoLow ? 2.4 : 1.4,
          opacity: dimmed ? 0.48 : 1,
        },
        playable && styles.cardPlayableShadow,
        animatedStyle,
      ]}
    >
      <View
        style={[
          styles.innerFrame,
          {
            borderColor:
              isAssoHigh || isSettebello
                ? 'rgba(184, 126, 20, 0.5)'
                : isAssoLow
                  ? 'rgba(188, 40, 40, 0.35)'
                  : 'rgba(26, 33, 30, 0.09)',
          },
        ]}
      >
        <View style={styles.cornerTopLeft}>
          <Text
            style={[
              styles.rankText,
              { fontSize: dim.font, color: accentColor, lineHeight: dim.font + 1 },
            ]}
          >
            {rankLabel}
          </Text>
          <SuitSymbol suit={visualSuit} size={dim.pip} />
        </View>

        <View style={styles.centerEmblem}>
          {isCourt && size !== 'xs' && (
            <CourtCrownBadge rankLabel={rankLabel} color={accentColor} size={dim.pip + 3} />
          )}
          <SuitSymbol suit={visualSuit} size={dim.center} />
        </View>

        {size !== 'xs' && (
          <View style={styles.cornerBottomRight}>
            <Text
              style={[
                styles.rankText,
                { fontSize: dim.font, color: accentColor, lineHeight: dim.font + 1 },
              ]}
            >
              {rankLabel}
            </Text>
            <SuitSymbol suit={visualSuit} size={dim.pip} />
          </View>
        )}

        {(isAssoHigh || isAssoLow) && size !== 'xs' && (
          <View
            style={[
              styles.specialChip,
              { backgroundColor: isAssoHigh ? COLORS.gold : COLORS.danger },
            ]}
          >
            <Text
              style={[
                styles.specialChipText,
                { color: isAssoHigh ? '#1A1405' : '#FFF' },
              ]}
            >
              {isAssoHigh ? 'MAX' : 'MIN'}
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
    borderRadius: 10,
    backgroundColor: COLORS.cardPaper,
    padding: 2.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.34,
    shadowRadius: 5,
    elevation: 5,
  },
  cardPlayableShadow: {
    shadowColor: COLORS.gold,
    shadowOpacity: 0.25,
    shadowRadius: 7,
    elevation: 6,
  },
  cardBack: {
    backgroundColor: COLORS.cardBackBg,
    borderWidth: 1.5,
    borderColor: COLORS.goldDim,
  },
  cardBackInner: {
    flex: 1,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: '#102A1F',
  },
  innerFrame: {
    flex: 1,
    borderRadius: 7,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  cornerTopLeft: {
    position: 'absolute',
    top: 3,
    left: 4,
    alignItems: 'center',
  },
  cornerBottomRight: {
    position: 'absolute',
    bottom: 3,
    right: 4,
    alignItems: 'center',
    transform: [{ rotate: '180deg' }],
  },
  centerEmblem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  rankText: {
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  specialChip: {
    position: 'absolute',
    top: 3,
    right: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  specialChipText: {
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});
