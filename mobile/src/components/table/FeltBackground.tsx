import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * Luminous warm emerald Italian card-table felt with subtle brass table inlay.
 */
export const FeltBackground: React.FC = () => (
  <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="baizeGlow" cx="50%" cy="44%" rx="66%" ry="60%" fx="50%" fy="42%">
          <Stop offset="0%" stopColor="#1D6B4A" stopOpacity="1" />
          <Stop offset="52%" stopColor="#104932" stopOpacity="1" />
          <Stop offset="100%" stopColor="#072418" stopOpacity="1" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#baizeGlow)" />
      {/* Subtle brass inlay oval mimicking a classic Italian gaming table */}
      <Rect
        x="2.2"
        y="1.6"
        width="95.6"
        height="96.8"
        rx="4"
        fill="none"
        stroke="#E3B65B"
        strokeWidth="0.28"
        opacity={0.18}
      />
      <Ellipse
        cx="50"
        cy="45"
        rx="32"
        ry="21"
        fill="none"
        stroke="#E3B65B"
        strokeWidth="0.24"
        opacity={0.13}
      />
    </Svg>
  </View>
);
