import React, { memo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, radii, shadows } from '../../../theme';
import { LanguageFlagSvg } from '../../../i18n/languageFlags';

export type LanguageFlagProps = {
  /** The app's language code ("en", "mt"). */
  language: string;
  size?: number;
  style?: ViewStyle;
};

/**
 * A language's flag in a circle, as the web draws it: a soft shadow and a
 * faint inner ring so light flags (Japan, Finland) still have an edge.
 * Renders nothing for a language without a flag.
 */
function LanguageFlagBase({ language, size = 32, style }: LanguageFlagProps) {
  const Flag = LanguageFlagSvg(language);
  if (!Flag) {
    return null;
  }

  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.shadow, round, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.clip, round]}>
        <Flag width={size} height={size} preserveAspectRatio="xMidYMid slice" />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring, { borderRadius: size / 2 }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { backgroundColor: colors.accentSurface, ...shadows.subtle },
  clip: { overflow: 'hidden' },
  ring: { borderWidth: 1, borderColor: 'rgba(5, 49, 74, 0.12)', borderRadius: radii.pill },
});

export const LanguageFlag = memo(LanguageFlagBase);
