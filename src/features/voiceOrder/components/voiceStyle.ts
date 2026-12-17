import { useWindowDimensions } from 'react-native';

/**
 * The voice order screen's own palette, from its design: an illustrated room,
 * so it sits a shade apart from the app's flat theme on purpose.
 */
export const voiceColors = {
  navy: '#05314A',
  navyRaised: '#0D4A6B',
  orange: '#DC841F',
  peach: '#FCE6C9',
  peachLight: '#FEF3E4',
  peachDeep: '#FCD7B1',
  textMuted: '#5F7C8C',
  textOnNavyMuted: '#A9C3D1',
  white: '#FFFFFF',
} as const;

/** The design is drawn on a 390 × 844 phone; `u` turns its points into this screen's. */
export const DESIGN_WIDTH = 390;

export function useStageUnit(): number {
  const { width } = useWindowDimensions();
  return width / DESIGN_WIDTH;
}
