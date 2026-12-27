import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../../theme/tokens';

/**
 * Layered radial-vignette SVG felt surface simulating classic Italian tavern baize lighting.
 */
export const FeltBackground: React.FC = () => (
  <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="baize" cx="50%" cy="46%" rx="62%" ry="60%" fx="50%" fy="44%">
          <Stop offset="0%" stopColor={COLORS.feltHighlight} stopOpacity="1" />
          <Stop offset="58%" stopColor={COLORS.feltMid} stopOpacity="1" />
          <Stop offset="100%" stopColor={COLORS.feltDeep} stopOpacity="1" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#baize)" />
    </Svg>
  </View>
);
