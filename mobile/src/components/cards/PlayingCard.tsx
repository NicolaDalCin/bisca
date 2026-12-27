import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import {
  Card,
  DeckStyle,
  getCardRankLabel,
  resolveVisualSuit,
} from '@bisca/shared';
import { COLORS } from '../../theme/tokens';
import { getSuitAccentColor, SuitSymbol } from './SuitSymbols';
import { TrevisaneCardFace } from './TrevisaneCardFace';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

// Classic tall Venetian Carte Trevisane proportions (~1 : 1.56)
const DIMENSIONS: Record<
  CardSize,
  { width: number; height: number; font: number; pip: number }
> = {
  xs: { width: 42, height: 66, font: 10, pip: 9 },
  sm: { width: 60, height: 94, font: 12.5, pip: 11 },
  md: { width: 78, height: 122, font: 15, pip: 13 },
  lg: { width: 94, height: 146, font: 17, pip: 15 },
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
      { translateY: withSpring(selected ? -16 : 0, { damping: 16, stiffness: 220 }) },
      { scale: withSpring(scale.value, { damping: 16, stiffness: 260 }) },
      { rotate: rotated ? '90deg' : '0deg' },
    ],
  }));

  if (faceDown || !card) {
    return (
      <Animated.View
        entering={FadeInUp.delay(enterDelayMs).duration(190)}
        style={[
          styles.cardBase,
          styles.cardBack,
          { width: dim.width, height: dim.height },
          animatedStyle,
        ]}
      >
        <View style={styles.cardBackInner}>
          <Svg width="100%" height="100%" viewBox="0 0 60 94">
            <Defs>
              <Pattern id="venetianBack" width="10" height="10" patternUnits="userSpaceOnUse">
                <Path
                  d="M5 0 L10 5 L5 10 L0 5 Z"
                  fill="none"
                  stroke="#E5BD67"
                  strokeWidth="0.85"
                  opacity={0.48}
                />
              </Pattern>
            </Defs>
            <Rect x="0" y="0" width="60" height="94" fill="#6F171A" />
            <Rect x="3" y="3" width="54" height="88" rx="4" fill="url(#venetianBack)" />
            <Rect
              x="5"
              y="5"
              width="50"
              height="84"
              rx="3"
              fill="none"
              stroke="#E5BD67"
              strokeWidth="1.2"
            />
            <Circle cx="30" cy="47" r="10" fill="#511013" stroke="#E5BD67" strokeWidth="1.2" />
            <Path d="M30 39 L33 47 L30 55 L27 47 Z" fill="#E5BD67" />
            <Path d="M22 47 L30 44 L38 47 L30 50 Z" fill="#E5BD67" />
          </Svg>
        </View>
      </Animated.View>
    );
  }

  const visualSuit = resolveVisualSuit(card.suit, deckStyle);
  const rankLabel = getCardRankLabel(card, deckStyle);
  const accentColor = getSuitAccentColor(visualSuit);
  const isAssoHigh = specialBadge === 'asso-high';
  const isAssoLow = specialBadge === 'asso-low';
  const isSettebello =
    specialBadge === 'settebello' || (card.suit === 'denari' && card.rank === 7);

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
            : '#D6C8A6';

  const cardBody = (
    <Animated.View
      entering={FadeInUp.delay(enterDelayMs).duration(190)}
      style={[
        styles.cardBase,
        {
          width: dim.width,
          height: dim.height,
          borderColor,
          borderWidth: selected || highlighted || isAssoHigh || isAssoLow ? 2.4 : 1.3,
          opacity: dimmed ? 0.45 : 1,
        },
        playable && styles.cardPlayableShadow,
        animatedStyle,
      ]}
    >
      <View style={styles.faceClip}>
        <TrevisaneCardFace
          suit={visualSuit}
          rank={card.rank}
          isTrevigiane={deckStyle === 'trevigiane'}
        />

        {/* High-legibility top-left corner index badge */}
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

        {/* Bottom-right mirrored corner index */}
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

        {/* Bisca Asso di Denari MAX/MIN pill */}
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
    backgroundColor: '#FCF6E5',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.38,
    shadowRadius: 6,
    elevation: 6,
  },
  cardPlayableShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 8,
  },
  faceClip: {
    flex: 1,
    borderRadius: 8.5,
    overflow: 'hidden',
    position: 'relative',
  },
  cardBack: {
    backgroundColor: '#6F171A',
    borderWidth: 1.5,
    borderColor: '#E5BD67',
    padding: 2,
  },
  cardBackInner: {
    flex: 1,
    borderRadius: 7,
    overflow: 'hidden',
  },
  cornerTopLeft: {
    position: 'absolute',
    top: 3,
    left: 3,
    alignItems: 'center',
    backgroundColor: 'rgba(253, 248, 236, 0.92)',
    borderRadius: 5,
    paddingHorizontal: 2.5,
    paddingVertical: 1.5,
  },
  cornerBottomRight: {
    position: 'absolute',
    bottom: 3,
    right: 3,
    alignItems: 'center',
    backgroundColor: 'rgba(253, 248, 236, 0.92)',
    borderRadius: 5,
    paddingHorizontal: 2.5,
    paddingVertical: 1.5,
    transform: [{ rotate: '180deg' }],
  },
  rankText: {
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  specialChip: {
    position: 'absolute',
    top: 4,
    right: 4,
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
