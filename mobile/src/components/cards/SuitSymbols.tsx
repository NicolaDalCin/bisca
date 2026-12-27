import React from 'react';
import Svg, { Circle, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import { FrenchSuit, ItalianSuit } from '@bisca/shared';
import { COLORS } from '../../theme/tokens';

interface SuitSymbolProps {
  suit: ItalianSuit | FrenchSuit;
  size?: number;
}

export function getSuitAccentColor(suit: ItalianSuit | FrenchSuit): string {
  switch (suit) {
    case 'denari':
      return COLORS.cardInkGold;
    case 'coppe':
    case 'hearts':
    case 'diamonds':
      return COLORS.cardInkRed;
    case 'spade':
      return COLORS.cardInkBlue;
    case 'bastoni':
      return '#7A4A1C';
    case 'clubs':
    case 'spades':
    default:
      return COLORS.cardInkDark;
  }
}

export const SuitSymbol: React.FC<SuitSymbolProps> = ({ suit, size = 24 }) => {
  switch (suit) {
    // TREVIGIANE SUITS
    case 'denari':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Circle cx="32" cy="32" r="27" fill="#E6B23C" stroke="#8C5E0B" strokeWidth="3.5" />
          <Circle cx="32" cy="32" r="20" fill="#F8D878" stroke="#9E6E14" strokeWidth="2" />
          {/* 8-point Venetian sun star */}
          <Polygon
            points="32,12 36,24 48,20 40,32 48,44 36,40 32,52 28,40 16,44 24,32 16,20 28,24"
            fill="#B82925"
            opacity={0.9}
          />
          <Circle cx="32" cy="32" r="6" fill="#FDE68A" stroke="#8C5E0B" strokeWidth="2" />
        </Svg>
      );

    case 'coppe':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          {/* Ornate Venetian golden-crimson chalice */}
          <Path
            d="M15 12 H49 L45 31 C44 38 38 42 32 42 C26 42 20 38 19 31 Z"
            fill="#C02B2B"
            stroke="#7B1818"
            strokeWidth="2.8"
          />
          <Path
            d="M17 16 H47"
            stroke="#F4C95D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <Rect x="28" y="42" width="8" height="10" rx="2" fill="#D9A338" stroke="#7B520D" strokeWidth="2" />
          <Path
            d="M19 55 C22 50 42 50 45 55 Z"
            fill="#E3B34C"
            stroke="#7B520D"
            strokeWidth="2.5"
          />
          <Circle cx="32" cy="27" r="4.5" fill="#F4C95D" />
        </Svg>
      );

    case 'spade':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          {/* Curved Venetian scimitar sword */}
          <Path
            d="M36 7 C43 16 42 32 34 45 L28 43 C34 31 35 18 31 10 Z"
            fill="#2B679C"
            stroke="#133252"
            strokeWidth="2.5"
          />
          <Path
            d="M35 12 C38 20 37 31 32 42"
            stroke="#B6DCFA"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Crossguard */}
          <Path
            d="M19 42 Q31 48 43 42"
            fill="none"
            stroke="#D9A338"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Hilt & Pommel */}
          <Line x1="31" y1="45" x2="29" y2="55" stroke="#7A4A1C" strokeWidth="5" strokeLinecap="round" />
          <Circle cx="28.5" cy="57" r="3.5" fill="#E3B34C" stroke="#7B520D" strokeWidth="1.5" />
        </Svg>
      );

    case 'bastoni':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          {/* Rustic ceremonial Trevigiano staff */}
          <G transform="rotate(-12 32 32)">
            <Path
              d="M27 9 C27 6 37 6 37 9 L39 54 C39 58 25 58 25 54 Z"
              fill="#8D5524"
              stroke="#4B2B10"
              strokeWidth="2.6"
            />
            <Line x1="26" y1="22" x2="38" y2="20" stroke="#E2B456" strokeWidth="3.2" />
            <Line x1="26" y1="34" x2="38" y2="32" stroke="#C02B2B" strokeWidth="3.2" />
            <Line x1="25" y1="45" x2="39" y2="43" stroke="#E2B456" strokeWidth="3.2" />
            <Circle cx="32" cy="14" r="3" fill="#2E7D32" />
          </G>
        </Svg>
      );

    // FRENCH SUITS
    case 'hearts':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Path
            d="M32 55 C28 51 10 38 10 23 C10 14 17 8 24 8 C28.5 8 31 11 32 14 C33 11 35.5 8 40 8 C47 8 54 14 54 23 C54 38 36 51 32 55 Z"
            fill={COLORS.cardInkRed}
          />
        </Svg>
      );

    case 'diamonds':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Polygon points="32,6 54,32 32,58 10,32" fill={COLORS.cardInkRed} />
        </Svg>
      );

    case 'spades':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Path
            d="M32 7 C26 16 10 26 10 37 C10 44 16 49 22 49 C26 49 29 47 30.5 44.5 C30 50 27 54 23 57 H41 C37 54 34 50 33.5 44.5 C35 47 38 49 42 49 C48 49 54 44 54 37 C54 26 38 16 32 7 Z"
            fill={COLORS.cardInkDark}
          />
        </Svg>
      );

    case 'clubs':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Circle cx="32" cy="19" r="11" fill={COLORS.cardInkDark} />
          <Circle cx="20" cy="34" r="11" fill={COLORS.cardInkDark} />
          <Circle cx="44" cy="34" r="11" fill={COLORS.cardInkDark} />
          <Path d="M29 36 H35 L39 56 H25 Z" fill={COLORS.cardInkDark} />
        </Svg>
      );
  }
};

export const CourtCrownBadge: React.FC<{ rankLabel: string; color: string; size?: number }> = ({
  rankLabel,
  color,
  size = 18,
}) => {
  if (rankLabel === 'R' || rankLabel === 'K') {
    return (
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Path
          d="M4 24 L6 10 L12 16 L16 7 L20 16 L26 10 L28 24 Z"
          fill="#E2B456"
          stroke={color}
          strokeWidth="2"
        />
      </Svg>
    );
  }
  if (rankLabel === 'C' || rankLabel === 'Q') {
    return (
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Path
          d="M6 24 L9 12 L16 17 L23 12 L26 24 Z"
          fill="#F4C95D"
          stroke={color}
          strokeWidth="2"
        />
        <Circle cx="16" cy="9" r="2.5" fill={color} />
      </Svg>
    );
  }
  if (rankLabel === 'F' || rankLabel === 'J') {
    return (
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Path
          d="M8 23 Q16 7 25 11 Q19 17 21 23 Z"
          fill={color}
          opacity={0.85}
        />
      </Svg>
    );
  }
  return null;
};
