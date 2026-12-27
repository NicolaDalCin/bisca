import { useWindowDimensions } from 'react-native';

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isCompactWidth = width < 380;
  const isShortHeight = height < 460;
  const isTablet = Math.min(width, height) >= 640;

  return {
    width,
    height,
    isLandscape,
    isCompactWidth,
    isShortHeight,
    isTablet,
  };
}
