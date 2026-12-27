import React from 'react';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { FrenchSuit, ItalianSuit } from '@bisca/shared';

interface CardFaceProps {
  suit: ItalianSuit | FrenchSuit;
  rank: number; // Italian 1..10; French 2..14
  isTrevigiane: boolean;
}

// ---------- Reusable Venetian SVG Pips (rendered in 120x196 card coordinate space) ----------

const DenaroCoin: React.FC<{ cx: number; cy: number; r: number; glow?: boolean }> = ({
  cx,
  cy,
  r,
  glow = false,
}) => (
  <G>
    {glow && <Circle cx={cx} cy={cy} r={r + 4.5} fill="#F5C542" opacity={0.32} />}
    <Circle cx={cx} cy={cy} r={r} fill="#E7B336" stroke="#85530A" strokeWidth={1.6} />
    <Circle cx={cx} cy={cy} r={r * 0.76} fill="#FAE08C" stroke="#9B6610" strokeWidth={1} />
    <Polygon
      points={`${cx},${cy - r * 0.65} ${cx + r * 0.16},${cy - r * 0.16} ${cx + r * 0.65},${cy} ${cx + r * 0.16},${cy + r * 0.16} ${cx},${cy + r * 0.65} ${cx - r * 0.16},${cy + r * 0.16} ${cx - r * 0.65},${cy} ${cx - r * 0.16},${cy - r * 0.16}`}
      fill="#B92722"
    />
    <Circle cx={cx} cy={cy} r={r * 0.22} fill="#FFF2B8" stroke="#85530A" strokeWidth={0.9} />
  </G>
);

const CoppaChalice: React.FC<{ cx: number; cy: number; scale?: number; flipped?: boolean }> = ({
  cx,
  cy,
  scale = 1,
  flipped = false,
}) => (
  <G transform={`translate(${cx}, ${cy}) scale(${scale}, ${flipped ? -scale : scale})`}>
    {/* Bowl */}
    <Path
      d="M-11 -13 H11 L9 -1 C8 4 4 7 0 7 C-4 7 -8 4 -9 -1 Z"
      fill="#E5B038"
      stroke="#7A4C09"
      strokeWidth={1.5}
    />
    {/* Crimson enamel band */}
    <Path d="M-9 -9 H9 L8 -3 H-8 Z" fill="#C42B27" />
    <Line x1={-10} y1={-11} x2={10} y2={-11} stroke="#FFF0B2" strokeWidth={1.6} />
    {/* Stem & Foot */}
    <Rect x={-2.5} y={7} width={5} height={5.5} rx={1.2} fill="#D59A2B" stroke="#7A4C09" strokeWidth={1.1} />
    <Path d="M-8 15 C-6 11.5 6 11.5 8 15 Z" fill="#E8B742" stroke="#7A4C09" strokeWidth={1.4} />
    <Circle cx={0} cy={-6} r={2} fill="#FCE394" />
  </G>
);

const CurvedSpada: React.FC<{ side: 'left' | 'right'; offset?: number }> = ({
  side,
  offset = 0,
}) => {
  const sx = side === 'left' ? 1 : -1;
  return (
    <G transform={`translate(60, 98) scale(${sx}, 1) translate(${offset}, 0)`}>
      {/* Curved Venetian scimitar arching outward to the left */}
      <Path
        d="M-5 -62 C-34 -34 -34 26 -6 56 L-1 51 C-24 25 -24 -30 0 -57 Z"
        fill="#2A6EA6"
        stroke="#123454"
        strokeWidth={1.5}
      />
      <Path
        d="M-4 -56 C-28 -30 -28 24 -4 50"
        fill="none"
        stroke="#C5E4FF"
        strokeWidth={1.3}
      />
      {/* Golden crossguard & hilt at bottom */}
      <Path d="M-13 51 Q-4 58 5 51" fill="none" stroke="#E2B246" strokeWidth={3.2} strokeLinecap="round" />
      <Line x1={-4} y1={54} x2={-2} y2={64} stroke="#8B4B1E" strokeWidth={3.5} strokeLinecap="round" />
      <Circle cx={-2} cy={66} r={2.6} fill="#E5B64C" stroke="#6B4208" strokeWidth={1} />
    </G>
  );
};

const StraightCenterSpada: React.FC<{ tall?: boolean }> = ({ tall = false }) => (
  <G transform="translate(60, 98)">
    <Path
      d={tall ? 'M0 -68 L5 -52 L4 44 H-4 L-5 -52 Z' : 'M0 -56 L4 -43 L3 36 H-3 L-4 -43 Z'}
      fill="#2D74AE"
      stroke="#123454"
      strokeWidth={1.6}
    />
    <Line x1={0} y1={tall ? -62 : -50} x2={0} y2={tall ? 42 : 34} stroke="#D4ECFF" strokeWidth={1.4} />
    {/* Ornate golden crossguard */}
    <Path
      d={tall ? 'M-16 44 Q0 52 16 44' : 'M-12 36 Q0 43 12 36'}
      fill="none"
      stroke="#E6B645"
      strokeWidth={4}
      strokeLinecap="round"
    />
    <Line
      x1={0}
      y1={tall ? 46 : 38}
      x2={0}
      y2={tall ? 64 : 53}
      stroke="#7F3F16"
      strokeWidth={4.2}
      strokeLinecap="round"
    />
    <Circle cx={0} cy={tall ? 66 : 55} r={3.5} fill="#E8B84B" stroke="#754909" strokeWidth={1.2} />
  </G>
);

const DiagonalBastone: React.FC<{ angle: number; dx?: number; dy?: number; len?: number }> = ({
  angle,
  dx = 0,
  dy = 0,
  len = 114,
}) => {
  const half = len / 2;
  return (
    <G transform={`translate(${60 + dx}, ${98 + dy}) rotate(${angle})`}>
      <Rect
        x={-4.8}
        y={-half}
        width={9.6}
        height={len}
        rx={4.5}
        fill="#A46127"
        stroke="#4D290D"
        strokeWidth={1.5}
      />
      {/* Traditional Venetian colorful bands */}
      <Rect x={-4.6} y={-half + 14} width={9.2} height={8} fill="#E5B644" />
      <Rect x={-4.6} y={-8} width={9.2} height={16} fill="#C22B27" />
      <Rect x={-4.6} y={half - 22} width={9.2} height={8} fill="#E5B644" />
      <Line x1={-4.6} y1={-half + 30} x2={4.6} y2={-half + 30} stroke="#2E7D32" strokeWidth={2.5} />
      <Line x1={-4.6} y1={half - 30} x2={4.6} y2={half - 30} stroke="#2E7D32" strokeWidth={2.5} />
    </G>
  );
};

// ---------- Illustrated Trevigiane Court Figures (8 = Fante, 9 = Cavallo, 10 = Re) ----------

const TrevigianaCourtFigure: React.FC<{
  suit: ItalianSuit;
  rank: 8 | 9 | 10;
}> = ({ suit, rank }) => {
  const title = rank === 8 ? 'FANTE' : rank === 9 ? 'CAVALLO' : 'RE';
  const robeColor =
    suit === 'coppe'
      ? '#BD2724'
      : suit === 'spade'
        ? '#1E5485'
        : suit === 'denari'
          ? '#B87414'
          : '#216843';
  const trimColor = '#E7B94B';

  const renderHeldSuit = (x: number, y: number) => {
    if (suit === 'denari') return <DenaroCoin cx={x} cy={y} r={11.5} />;
    if (suit === 'coppe') return <CoppaChalice cx={x} cy={y} scale={0.92} />;
    if (suit === 'spade') {
      return (
        <G transform={`translate(${x}, ${y}) rotate(18)`}>
          <Path d="M0 -24 L3.5 -15 L2.5 14 H-2.5 L-3.5 -15 Z" fill="#2A6EA6" stroke="#123454" strokeWidth={1.3} />
          <Line x1={-8} y1={14} x2={8} y2={14} stroke="#E5B645" strokeWidth={3} strokeLinecap="round" />
          <Line x1={0} y1={15} x2={0} y2={22} stroke="#783D16" strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    }
    return (
      <G transform={`translate(${x}, ${y}) rotate(-18)`}>
        <Rect x={-3.5} y={-22} width={7} height={44} rx={3} fill="#9A5922" stroke="#4A270C" strokeWidth={1.3} />
        <Rect x={-3.4} y={-6} width={6.8} height={10} fill="#C22B27" />
        <Line x1={-3.4} y1={-12} x2={3.4} y2={-12} stroke="#E5B644" strokeWidth={2.5} />
        <Line x1={-3.4} y1={12} x2={3.4} y2={12} stroke="#E5B644" strokeWidth={2.5} />
      </G>
    );
  };

  return (
    <G>
      {/* Arched Venetian niche background */}
      <Path
        d="M21 154 V56 C21 36 38 24 60 24 C82 24 99 36 99 56 V154 Z"
        fill="#F4E7C8"
        stroke="#C59938"
        strokeWidth={1.6}
      />
      <Path
        d="M25 150 V58 C25 40 40 29 60 29 C80 29 95 40 95 58 V150 Z"
        fill="none"
        stroke="#B92A25"
        strokeWidth={0.9}
        strokeDasharray="3 2"
      />

      {/* FANTE (8): Venetian Page with plumed beret */}
      {rank === 8 && (
        <G>
          {/* Feathered hat */}
          <Path d="M44 53 Q60 39 76 53 Z" fill={robeColor} stroke="#2B1D12" strokeWidth={1.4} />
          <Path d="M72 47 Q86 35 81 51" fill="none" stroke="#C82A26" strokeWidth={3} strokeLinecap="round" />
          {/* Head */}
          <Circle cx={58} cy={63} r={10} fill="#F5D3B0" stroke="#4D3422" strokeWidth={1.3} />
          <Circle cx={55} cy={62} r={1.2} fill="#2A1D14" />
          <Circle cx={61} cy={62} r={1.2} fill="#2A1D14" />
          {/* White collar & Tunic */}
          <Path d="M47 74 L58 80 L69 74 L75 118 H41 Z" fill={robeColor} stroke="#2B1D12" strokeWidth={1.5} />
          <Line x1={58} y1={79} x2={58} y2={118} stroke={trimColor} strokeWidth={3} />
          <Rect x={42} y={100} width={32} height={6} fill={trimColor} stroke="#5B3F0B" strokeWidth={1} />
          {/* Legs */}
          <Rect x={45} y={118} width={10} height={26} rx={3} fill="#D9A73E" stroke="#3B2711" strokeWidth={1.3} />
          <Rect x={61} y={118} width={10} height={26} rx={3} fill="#C22B27" stroke="#3B2711" strokeWidth={1.3} />
          {renderHeldSuit(82, 88)}
        </G>
      )}

      {/* CAVALLO (9): Rearing Venetian Horse & Knight */}
      {rank === 9 && (
        <G>
          {/* Horse body & rearing neck */}
          <Path
            d="M31 136 Q33 106 49 95 L56 76 Q61 68 70 72 L67 83 Q78 86 83 102 L86 138 H74 L70 116 L51 118 L43 138 Z"
            fill="#8D5524"
            stroke="#3C210C"
            strokeWidth={1.6}
          />
          {/* White blaze & mane */}
          <Path d="M51 91 Q46 78 55 72" fill="none" stroke="#F8ECCF" strokeWidth={3} strokeLinecap="round" />
          {/* Saddle blanket */}
          <Path d="M45 96 H72 L75 113 H44 Z" fill={robeColor} stroke={trimColor} strokeWidth={1.6} />
          {/* Knight rider torso & plumed helm */}
          <Path d="M49 69 L58 64 L68 70 L69 97 H48 Z" fill={robeColor} stroke="#2B1D12" strokeWidth={1.4} />
          <Circle cx={58} cy={56} r={8.5} fill="#F5D3B0" stroke="#4D3422" strokeWidth={1.3} />
          <Path d="M49 53 Q58 41 68 53 Z" fill="#C9A23F" stroke="#4D3422" strokeWidth={1.3} />
          <Path d="M59 44 Q73 34 75 48" fill="none" stroke="#C42B27" strokeWidth={3} strokeLinecap="round" />
          {renderHeldSuit(83, 72)}
        </G>
      )}

      {/* RE (10): Crowned Venetian King / Doge */}
      {rank === 10 && (
        <G>
          {/* Royal Golden Crown */}
          <Path
            d="M44 55 L46 39 L53 47 L60 36 L67 47 L74 39 L76 55 Z"
            fill="#F0C14B"
            stroke="#734A08"
            strokeWidth={1.5}
          />
          <Circle cx={60} cy={49} r={2.2} fill="#C22B27" />
          {/* Head & royal beard */}
          <Circle cx={60} cy={65} r={10.5} fill="#F5D3B0" stroke="#4D3422" strokeWidth={1.3} />
          <Path d="M50 68 Q60 82 70 68 Q66 77 60 79 Q54 77 50 68 Z" fill="#D5CEC2" stroke="#5A5348" strokeWidth={1} />
          <Circle cx={56.5} cy={63} r={1.2} fill="#2A1D14" />
          <Circle cx={63.5} cy={63} r={1.2} fill="#2A1D14" />
          {/* Royal velvet mantle & ermine trim */}
          <Path
            d="M36 80 Q60 72 84 80 L88 144 H32 Z"
            fill={robeColor}
            stroke="#2B1D12"
            strokeWidth={1.6}
          />
          <Path d="M52 78 L60 144 L68 78 Z" fill="#FAF4E4" stroke={trimColor} strokeWidth={1.5} />
          <Rect x={37} y={106} width={46} height={7} fill={trimColor} stroke="#6E4909" strokeWidth={1.1} />
          {renderHeldSuit(83, 94)}
        </G>
      )}

      {/* Clear readable banner at bottom of niche */}
      <Rect
        x={23}
        y={144}
        width={74}
        height={18}
        rx={4}
        fill={robeColor}
        stroke={trimColor}
        strokeWidth={1.3}
      />
      <SvgText
        x={60}
        y={156.5}
        fill="#FCF6E5"
        fontSize={10.5}
        fontWeight="900"
        textAnchor="middle"
        letterSpacing={0.9}
      >
        {title}
      </SvgText>
    </G>
  );
};

// ---------- Authentic Pip Positions for 2..7 (and 2..10 French) ----------

const PIP_LAYOUTS: Record<number, [number, number, boolean?][]> = {
  2: [
    [60, 56],
    [60, 140, true],
  ],
  3: [
    [60, 48],
    [60, 98],
    [60, 148, true],
  ],
  4: [
    [40, 56],
    [80, 56],
    [40, 140, true],
    [80, 140, true],
  ],
  5: [
    [39, 54],
    [81, 54],
    [60, 98],
    [39, 142, true],
    [81, 142, true],
  ],
  6: [
    [40, 50],
    [80, 50],
    [40, 98],
    [80, 98],
    [40, 146, true],
    [80, 146, true],
  ],
  7: [
    [40, 48],
    [80, 48],
    [60, 98],
    [40, 98],
    [80, 98],
    [40, 148, true],
    [80, 148, true],
  ],
  8: [
    [40, 46],
    [80, 46],
    [60, 72],
    [40, 98],
    [80, 98],
    [60, 124, true],
    [40, 150, true],
    [80, 150, true],
  ],
  9: [
    [40, 44],
    [80, 44],
    [40, 78],
    [80, 78],
    [60, 98],
    [40, 118, true],
    [80, 118, true],
    [40, 152, true],
    [80, 152, true],
  ],
  10: [
    [40, 42],
    [80, 42],
    [60, 62],
    [40, 78],
    [80, 78],
    [40, 118, true],
    [80, 118, true],
    [60, 134, true],
    [40, 154, true],
    [80, 154, true],
  ],
};

// Specific cleaner 7-pip layout (3 left, 1 center, 3 right — classic Italian 7!)
const SEVEN_TREVIGIANA: [number, number, boolean?][] = [
  [38, 48],
  [82, 48],
  [38, 98],
  [60, 98],
  [82, 98],
  [38, 148, true],
  [82, 148, true],
];

const FrenchPip: React.FC<{ suit: FrenchSuit; cx: number; cy: number; size: number; flipped?: boolean }> = ({
  suit,
  cx,
  cy,
  size,
  flipped = false,
}) => {
  const s = size / 24;
  return (
    <G transform={`translate(${cx}, ${cy}) scale(${s}, ${flipped ? -s : s})`}>
      {suit === 'hearts' && (
        <Path
          d="M0 11 C-2 9 -11 2 -11 -5 C-11 -9 -7.5 -12 -4 -12 C-1.8 -12 -0.5 -10.5 0 -9 C0.5 -10.5 1.8 -12 4 -12 C7.5 -12 11 -9 11 -5 C11 2 2 9 0 11 Z"
          fill="#C22727"
        />
      )}
      {suit === 'diamonds' && (
        <Polygon points="0,-12 10,0 0,12 -10,0" fill="#C22727" />
      )}
      {suit === 'spades' && (
        <Path
          d="M0 -12 C-3 -7 -11 -2 -11 3.5 C-11 7 -8 9.5 -4.8 9.5 C-2.8 9.5 -1.3 8.5 -0.7 7.2 C-1 9.8 -2.3 11.4 -4.2 12.5 H4.2 C2.3 11.4 1 9.8 0.7 7.2 C1.3 8.5 2.8 9.5 4.8 9.5 C8 9.5 11 7 11 3.5 C11 -2 3 -7 0 -12 Z"
          fill="#1A2220"
        />
      )}
      {suit === 'clubs' && (
        <G fill="#1A2220">
          <Circle cx={0} cy={-5.5} r={5.2} />
          <Circle cx={-5.6} cy={2} r={5.2} />
          <Circle cx={5.6} cy={2} r={5.2} />
          <Path d="M-1.5 3 H1.5 L3.6 12 H-3.6 Z" />
        </G>
      )}
    </G>
  );
};

export const TrevisaneCardFace: React.FC<CardFaceProps> = ({
  suit,
  rank,
  isTrevigiane,
}) => {
  // Normalize rank into 1..10 when viewing French 36/52 deck in Trevigiane style
  const normalizedItRank =
    rank === 14 ? 1 : rank === 11 ? 8 : rank === 12 ? 9 : rank === 13 ? 10 : rank;

  if (isTrevigiane) {
    const itSuit = suit as ItalianSuit;
    const r = Math.max(1, Math.min(10, normalizedItRank));

    return (
      <Svg width="100%" height="100%" viewBox="0 0 120 196">
        <Defs>
          <LinearGradient id="paperGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#FDF8EC" />
            <Stop offset="100%" stopColor="#F5ECD5" />
          </LinearGradient>
        </Defs>

        {/* Warm antique parchment base & Venetian double frame */}
        <Rect x={0} y={0} width={120} height={196} rx={10} fill="url(#paperGrad)" />
        <Rect
          x={5}
          y={5}
          width={110}
          height={186}
          rx={7}
          fill="none"
          stroke="#C7A14A"
          strokeWidth={1.3}
        />
        <Rect
          x={8.5}
          y={8.5}
          width={103}
          height={179}
          rx={5}
          fill="none"
          stroke="rgba(130, 42, 34, 0.22)"
          strokeWidth={0.9}
        />

        {/* COURT CARDS (8=Fante, 9=Cavallo, 10=Re) */}
        {(r === 8 || r === 9 || r === 10) && (
          <TrevigianaCourtFigure suit={itSuit} rank={r} />
        )}

        {/* ASSO (1) */}
        {r === 1 && itSuit === 'denari' && (
          <G>
            {/* Grand Venetian Sun-Coin Asso di Denari */}
            <Circle cx={60} cy={98} r={42} fill="#E7B336" opacity={0.18} />
            <DenaroCoin cx={60} cy={98} r={34} glow />
            <Rect x={24} y={32} width={72} height={16} rx={4} fill="#B92722" stroke="#E7B336" strokeWidth={1.2} />
            <SvgText x={60} y={43.5} fill="#FCF6E5" fontSize={9.5} fontWeight="900" textAnchor="middle" letterSpacing={1.2}>
              DENARI
            </SvgText>
            <Rect x={30} y={148} width={60} height={15} rx={4} fill="#1C3D2E" stroke="#E7B336" strokeWidth={1.1} />
            <SvgText x={60} y={158.5} fill="#F8DE88" fontSize={9} fontWeight="900" textAnchor="middle" letterSpacing={1.2}>
              ASSO
            </SvgText>
          </G>
        )}

        {r === 1 && itSuit === 'coppe' && (
          <G>
            <Ellipse cx={60} cy={100} rx={36} ry={48} fill="#E5B038" opacity={0.14} />
            <CoppaChalice cx={60} cy={98} scale={2.4} />
            <Rect x={28} y={150} width={64} height={15} rx={4} fill="#B92722" stroke="#E7B336" strokeWidth={1.1} />
            <SvgText x={60} y={160.5} fill="#FCF6E5" fontSize={9} fontWeight="900" textAnchor="middle" letterSpacing={1.2}>
              COPPE
            </SvgText>
          </G>
        )}

        {r === 1 && itSuit === 'spade' && (
          <G>
            <StraightCenterSpada tall />
            {/* Classic Venetian scrolling crimson ribbon */}
            <Path
              d="M31 74 Q60 63 89 74 L86 86 Q60 76 34 86 Z"
              fill="#B92722"
              stroke="#E6B645"
              strokeWidth={1.1}
            />
            <SvgText x={60} y={79.5} fill="#FCF6E5" fontSize={8.5} fontWeight="900" textAnchor="middle" letterSpacing={1.3}>
              SPADE
            </SvgText>
          </G>
        )}

        {r === 1 && itSuit === 'bastoni' && (
          <G>
            <DiagonalBastone angle={0} len={132} />
            {/* Heraldic green leaves & scroll */}
            <Path d="M40 72 Q52 62 56 76 Q46 82 40 72 Z" fill="#2E7D32" stroke="#18471B" strokeWidth={1} />
            <Path d="M80 72 Q68 62 64 76 Q74 82 80 72 Z" fill="#2E7D32" stroke="#18471B" strokeWidth={1} />
            <Rect x={24} y={91} width={72} height={15} rx={4} fill="#7B4316" stroke="#E6B645" strokeWidth={1.1} />
            <SvgText x={60} y={101.5} fill="#FCF6E5" fontSize={8.5} fontWeight="900" textAnchor="middle" letterSpacing={1.1}>
              BASTONI
            </SvgText>
          </G>
        )}

        {/* NUMBER CARDS 2..7: DENARI */}
        {r >= 2 && r <= 7 && itSuit === 'denari' && (
          <G>
            {(r === 7 ? SEVEN_TREVIGIANA : PIP_LAYOUTS[r]).map(([x, y], i) => (
              <DenaroCoin
                key={i}
                cx={x}
                cy={y}
                r={r <= 4 ? 17 : r === 7 ? 13 : 14.5}
                glow={r === 7 && i === 3}
              />
            ))}
          </G>
        )}

        {/* NUMBER CARDS 2..7: COPPE */}
        {r >= 2 && r <= 7 && itSuit === 'coppe' && (
          <G>
            {(r === 7 ? SEVEN_TREVIGIANA : PIP_LAYOUTS[r]).map(([x, y, flip], i) => (
              <CoppaChalice
                key={i}
                cx={x}
                cy={y}
                scale={r <= 3 ? 1.28 : r <= 5 ? 1.06 : 0.92}
                flipped={Boolean(flip)}
              />
            ))}
          </G>
        )}

        {/* NUMBER CARDS 2..7: SPADE (Venetian curved scimitars!) */}
        {r >= 2 && r <= 7 && itSuit === 'spade' && (
          <G>
            <CurvedSpada side="left" offset={0} />
            <CurvedSpada side="right" offset={0} />
            {r >= 4 && (
              <>
                <CurvedSpada side="left" offset={-9} />
                <CurvedSpada side="right" offset={-9} />
              </>
            )}
            {r >= 6 && (
              <>
                <CurvedSpada side="left" offset={9} />
                <CurvedSpada side="right" offset={9} />
              </>
            )}
            {(r === 3 || r === 5 || r === 7) ? (
              <StraightCenterSpada />
            ) : (
              <Circle cx={60} cy={98} r={7} fill="#C22B27" stroke="#E5B645" strokeWidth={1.6} />
            )}
          </G>
        )}

        {/* NUMBER CARDS 2..7: BASTONI (Crossed Venetian batons!) */}
        {r >= 2 && r <= 7 && itSuit === 'bastoni' && (
          <G>
            <DiagonalBastone angle={32} />
            <DiagonalBastone angle={-32} />
            {r >= 4 && (
              <>
                <DiagonalBastone angle={32} dx={-12} len={102} />
                <DiagonalBastone angle={-32} dx={12} len={102} />
              </>
            )}
            {r >= 6 && (
              <>
                <DiagonalBastone angle={32} dx={12} len={102} />
                <DiagonalBastone angle={-32} dx={-12} len={102} />
              </>
            )}
            {(r === 3 || r === 5 || r === 7) && <DiagonalBastone angle={0} len={118} />}
            <Circle cx={60} cy={98} r={6} fill="#E5B644" stroke="#7A4414" strokeWidth={1.5} />
          </G>
        )}
      </Svg>
    );
  }

  // ---------- FRENCH DECK FACE (for Durak & optional French style) ----------
  const frSuit = suit as FrenchSuit;
  const frRank = rank === 1 ? 14 : rank;
  const isRed = frSuit === 'hearts' || frSuit === 'diamonds';
  const accent = isRed ? '#C22727' : '#1A2220';

  return (
    <Svg width="100%" height="100%" viewBox="0 0 120 196">
      <Rect x={0} y={0} width={120} height={196} rx={10} fill="#FBF8F1" />
      <Rect
        x={5.5}
        y={5.5}
        width={109}
        height={185}
        rx={7}
        fill="none"
        stroke="rgba(26, 34, 32, 0.14)"
        strokeWidth={1.1}
      />

      {frRank === 14 && (
        <FrenchPip suit={frSuit} cx={60} cy={98} size={58} />
      )}

      {frRank >= 2 && frRank <= 10 && PIP_LAYOUTS[frRank] && (
        <G>
          {PIP_LAYOUTS[frRank].map(([x, y, flip], i) => (
            <FrenchPip
              key={i}
              suit={frSuit}
              cx={x}
              cy={y}
              size={frRank <= 5 ? 24 : 19}
              flipped={Boolean(flip)}
            />
          ))}
        </G>
      )}

      {frRank >= 11 && frRank <= 13 && (
        <G>
          <Rect
            x={22}
            y={34}
            width={76}
            height={128}
            rx={8}
            fill={isRed ? '#FCECEB' : '#ECEFEA'}
            stroke={accent}
            strokeWidth={1.4}
          />
          <FrenchPip suit={frSuit} cx={60} cy={88} size={42} />
          <Rect x={30} y={132} width={60} height={20} rx={5} fill={accent} />
          <SvgText
            x={60}
            y={146}
            fill="#FCF8F0"
            fontSize={12}
            fontWeight="900"
            textAnchor="middle"
            letterSpacing={1}
          >
            {frRank === 11 ? 'JACK' : frRank === 12 ? 'DONNA' : 'RE'}
          </SvgText>
        </G>
      )}
    </Svg>
  );
};
