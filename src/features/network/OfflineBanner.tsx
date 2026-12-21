import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppText } from '../../components/ui';
import { colors, radii, SCREEN_GUTTER, shadows, spacing } from '../../theme';
import { useTabBarMetrics } from '../../navigation/tabBarMetrics';
import { useAppSelector } from '../../store/hooks';
import { t } from '../../i18n/setup';
import { selectOfflineNotice } from './networkSlice';
import { retryConnection } from './connection';
import { bannerBottom, floatingAbove, isTabRoute, selectApiBusy } from './refresh';
import { useCurrentRouteName } from './useCurrentRoute';
import { selectBasketSummary } from '../basket/basketSlice';
import { selectOrdersInProgress } from '../ordersInProgress/ordersInProgressSlice';
import { ordersSummary } from '../ordersInProgress/orderRules';
import { ACTIVE_ORDER_BAR_HEIGHT } from '../checkout/components/ActiveOrderBar';

/** How long Retry shows it is working at the least, so the spinner doesn't flash. */
const MIN_RETRY_MS = 1200;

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
  const metrics = useTabBarMetrics();
  const route = useCurrentRouteName();
  const basketBar = useAppSelector(state => !selectBasketSummary(state).isEmpty);
  const orders = useAppSelector(selectOrdersInProgress);
  const ordersPill = ordersSummary(orders) !== null;
  const orderCard = orders.length > 0;
  const busy = useAppSelector(selectApiBusy);
  const [retrying, setRetrying] = useState(false);
  const [minElapsed, setMinElapsed] = useState(true);

  const retry = useCallback(() => {
    setRetrying(true);
    setMinElapsed(false);
    retryConnection();
  }, []);

  // Retry spins until the reloads it started are all back.
  useEffect(() => {
    if (!minElapsed) {
      const timer = setTimeout(() => setMinElapsed(true), MIN_RETRY_MS);
      return () => clearTimeout(timer);
    }
    if (retrying && !busy) {
      setRetrying(false);
    }
  }, [busy, minElapsed, retrying]);

  if (!notice) {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, {
          bottom:
            bannerBottom(isTabRoute(route), metrics) +
            floatingAbove(route, { basketBar, ordersPill, orderCard }, ACTIVE_ORDER_BAR_HEIGHT),
        }]}>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('restaurantPage.tryAgain')}
          accessibilityState={{ busy: retrying, disabled: retrying }}
          disabled={retrying}
          onPress={retry}
          hitSlop={8}
          style={styles.retry}>
          {retrying ? (
            <ActivityIndicator size="small" color={colors.accentBright} />
          ) : (
            <AppText variant="captionStrong" style={styles.retryLabel}>
              {t('restaurantPage.tryAgain')}
            </AppText>
          )}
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
  retry: { minWidth: 72, alignItems: 'center', paddingVertical: spacing.xs, paddingHorizontal: spacing.xs },
  retryLabel: { color: colors.accentBright },
});
