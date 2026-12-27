import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Pattern, Rect, Path, Defs } from 'react-native-svg';
import {
  Card,
  DeckStyle,
  getCardRankLabel,
  resolveVisualSuit,
} from '@bisca/shared';
import { COLORS } from '../../theme/tokens';
import { CourtCrownBadge, getSuitAccentColor, SuitSymbol } from './SuitSymbols';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

const DIMENSIONS: Record<CardSize, { width: number; height: number; font: number; pip: number; center: number }> = {
  xs: { width: 38, height: 56, font: 10, pip: 10, center: 18 },
  sm: { width: 58, height: 86, font: 13, pip: 13, center: 26 },
  md: { width: 74, height: 110, font: 16, pip: 15, center: 34 },
  lg: { width: 88, height: 130, font: 18, pip: 17, center: 42 },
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
        entering={FadeInUp.delay(enterDelayMs).duration(220)}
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
                  opacity={0.42}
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
              opacity={0.75}
            />
          </Svg>
        </View>
      </Animated.View>
    );
  }

  const visualSuit = resolveVisualSuit(card.suit, deckStyle);
  const rankLabel = getCardRankLabel(card, deckStyle);
  const accentColor = getSuitAccentColor(visualSuit);
  const isSettebello = card.suit === 'denari' && card.rank === 7;
  const isCourt = ['F', 'C', 'R', 'J', 'Q', 'K'].includes(rankLabel);

  const cardBody = (
    <Animated.View
      entering={FadeInUp.delay(enterDelayMs).duration(220)}
      style={[
        styles.cardBase,
        {
          width: dim.width,
          height: dim.height,
          borderColor: selected
            ? COLORS.gold
            : highlighted
              ? COLORS.success
              : isSettebello
                ? COLORS.goldDim
                : COLORS.cardPaperBorder,
          borderWidth: selected || highlighted ? 2.5 : 1.5,
          opacity: dimmed ? 0.52 : 1,
        },
        playable && styles.cardPlayableShadow,
        animatedStyle,
      ]}
    >
      {/* Inner decorative hairline frame */}
      <View
        style={[
          styles.innerFrame,
          {
            borderColor: isSettebello
              ? 'rgba(198, 138, 30, 0.55)'
              : 'rgba(28, 34, 32, 0.10)',
          },
        ]}
      >
        {/* Top-left corner index */}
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

        {/* Centerpiece emblem */}
        <View style={styles.centerEmblem}>
          {isCourt && size !== 'xs' && (
            <CourtCrownBadge rankLabel={rankLabel} color={accentColor} size={dim.pip + 3} />
          )}
          <SuitSymbol suit={visualSuit} size={dim.center} />
        </View>

        {/* Bottom-right inverted corner index */}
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
      </View>
    </Animated.View>
  );

  if (!onPress) {
    return cardBody;
  }

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (playable) scale.value = 0.95;
      }}
      onPressOut={() => {
        scale.value = 1;
      }}
      disabled={!playable && !onPress}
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
    padding: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.34,
    shadowRadius: 6,
    elevation: 5,
  },
  cardPlayableShadow: {
    shadowColor: COLORS.gold,
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 7,
  },
  cardBack: {
    backgroundColor: COLORS.cardBackBg,
    borderWidth: 1.5,
    borderColor: COLORS.goldDim,
    padding: 3,
  },
  cardBackInner: {
    flex: 1,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: '#112D21',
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
    fontWeight: '800',
    letterSpacing: -0.5,
  },
});
