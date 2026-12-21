import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppText } from '../../components/ui';
import { colors, radii, SCREEN_GUTTER, shadows, spacing } from '../../theme';
import { useTabBarMetrics } from '../../navigation/tabBarMetrics';
import { useAppSelector } from '../../store/hooks';
import { t } from '../../i18n/setup';
import { selectOfflineNotice } from './networkSlice';
import { retryConnection } from './connection';

/** A wifi signal struck through. */
function WifiOff() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M2 8.8a15 15 0 0 1 20 0" stroke={colors.textInverse} strokeWidth={2} strokeLinecap="round" />
      <Path d="M5.2 12.3a10 10 0 0 1 13.6 0" stroke={colors.textInverse} strokeWidth={2} strokeLinecap="round" />
      <Path d="M8.6 15.7a5 5 0 0 1 6.8 0" stroke={colors.textInverse} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={12} cy={19} r={1.4} fill={colors.textInverse} />
      <Path d="M3 3l18 18" stroke={colors.accentBright} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * The snackbar shown while Buzztill cannot be reached. The app stays usable
 * underneath on what was saved; it goes when a call gets through again or
 * the phone reconnects. Retry reloads what is on screen.
 */
export function OfflineBanner() {
  const notice = useAppSelector(selectOfflineNotice);
  const { clearance } = useTabBarMetrics();

  if (!notice) {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: clearance + spacing.sm }]}>
      <Animated.View
        entering={FadeInDown}
        exiting={FadeOutDown}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={styles.bar}>
        <WifiOff />
        <AppText variant="captionStrong" color="textInverse" style={styles.text}>
          {t(notice === 'offline' ? 'app.network.offline' : 'app.network.serverDown')}
        </AppText>
        <Pressable accessibilityRole="button" onPress={retryConnection} hitSlop={8} style={styles.retry}>
          <AppText variant="captionStrong" style={styles.retryLabel}>
            {t('restaurantPage.tryAgain')}
          </AppText>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: SCREEN_GUTTER, right: SCREEN_GUTTER },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceInverse,
    ...shadows.card,
  },
  text: { flex: 1 },
  retry: { paddingVertical: spacing.xs, paddingHorizontal: spacing.xs },
  retryLabel: { color: colors.accentBright },
});
