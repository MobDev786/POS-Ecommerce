import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AppText, Icon } from '../../../components/ui';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radii, shadows, spacing } from '../../../theme';
import { IN_PROGRESS } from '../copy';
import { useOrdersInProgress } from '../OrderRunnerProvider';
import { opensTracking, orderDetailKey, waitingInPanel, type OrderInProgress } from '../orderRules';
import { OrderInProgressRow, type OrderRowActions } from './OrderInProgressRow';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const REFRESH_MS = 30 * 1000;

/** "sent N min ago" moves on by itself. */
export function useNow(intervalMs = REFRESH_MS) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const needsCustomer = (order: OrderInProgress) => order.status === 'rejected' || order.status === 'attention';

/** The pill's dot, with a ripple while an order is still being decided. */
function PillDot({ ripple }: { ripple: boolean }) {
  const reduceMotion = useReducedMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    if (ripple && !reduceMotion) {
      ring.value = withRepeat(withTiming(1, { duration: 1100 }), -1, false);
    } else {
      cancelAnimation(ring);
      ring.value = 0;
    }
    return () => cancelAnimation(ring);
  }, [ripple, reduceMotion, ring]);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ripple ? 0.6 * (1 - ring.value) : 0,
    transform: [{ scale: 1 + ring.value * 1.4 }],
  }));
  return (
    <View style={styles.dotBox}>
      <Animated.View style={[styles.dot, styles.dotRing, ringStyle]} />
      <View style={styles.dot} />
    </View>
  );
}

/**
 * The customer's orders in progress, as on the web: a pill "Orders in
 * progress (n)" that opens and closes the list of them. Opens by itself when
 * an order needs the customer. On Home the list opens above the pill.
 */
export function OrdersInProgressList({
  keys,
  opensUpward = false,
  initiallyOpen = true,
  maxListHeight,
}: {
  keys?: readonly string[];
  opensUpward?: boolean;
  initiallyOpen?: boolean;
  /** Caps the list (it scrolls), for a list floating over a screen. */
  maxListHeight?: number;
}) {
  const navigation = useNavigation<Navigation>();
  const { orders: all, runner, dismiss, reorder } = useOrdersInProgress();
  const orders = useMemo(() => (keys ? all.filter(order => keys.includes(order.key)) : all), [all, keys]);
  const alert = orders.some(needsCustomer);
  const [expanded, setExpanded] = useState(initiallyOpen || alert);
  const now = useNow();
  const waiting = waitingInPanel(orders);

  useEffect(() => {
    if (alert) {
      setExpanded(true);
    }
  }, [alert]);

  const actions = useMemo<OrderRowActions>(
    () => ({
      onRetry: key => runner.retry(key),
      onReorder: key => {
        reorder(key);
      },
      onDismiss: key => dismiss(key),
      onTrack: () => navigation.navigate('Main', { screen: 'OrdersTab' }),
      // Pushed, so Back returns to the list the order was picked from.
      onOpen: order =>
        opensTracking(order)
          ? navigation.push('WaitingForRestaurant', { keys: [order.key] })
          : navigation.navigate('OrderDetail', { orderKey: orderDetailKey(order) }),
    }),
    [runner, reorder, dismiss, navigation],
  );
  const toggle = useCallback(() => setExpanded(open => !open), []);

  if (orders.length === 0) {
    return null;
  }

  const pill = (
    <View style={styles.pillRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${IN_PROGRESS.title} (${orders.length})`}
        onPress={toggle}
        style={({ pressed }) => [styles.pill, expanded ? styles.pillOpen : styles.pillClosed, pressed && styles.pressed]}>
        <PillDot ripple={waiting > 0} />
        <AppText
          variant="captionStrong"
          style={[styles.pillText, { color: expanded ? colors.accentSurface : colors.text }]}>
          {`${IN_PROGRESS.title} (${orders.length})`}
        </AppText>
        <View style={expanded === opensUpward ? undefined : styles.chevronFlip}>
          <Icon name="chevronDown" size={13} color={expanded ? colors.accentSurface : colors.textMuted} />
        </View>
      </Pressable>
      {!expanded && waiting > 0 ? (
        <AppText variant="caption" color="textMuted" numberOfLines={1} style={styles.hint}>
          {IN_PROGRESS.stage.pending}
        </AppText>
      ) : null}
    </View>
  );

  const list = expanded ? (
    <View style={[styles.card, opensUpward ? styles.cardAbove : styles.cardBelow]}>
      <ScrollView style={maxListHeight ? { maxHeight: maxListHeight } : undefined} bounces={false}>
        {orders.map(order => (
          <OrderInProgressRow key={order.key} order={order} now={now} actions={actions} />
        ))}
      </ScrollView>
    </View>
  ) : null;

  return (
    <View>
      {opensUpward ? list : null}
      {pill}
      {opensUpward ? null : list}
    </View>
  );
}

const styles = StyleSheet.create({
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
  },
  pillOpen: { backgroundColor: colors.primary },
  pillClosed: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadows.card,
  },
  pressed: { opacity: 0.85 },
  pillText: { fontSize: 11.5, lineHeight: 15, letterSpacing: 0.7, textTransform: 'uppercase' },
  chevronFlip: { transform: [{ rotate: '180deg' }] },
  hint: { flexShrink: 1 },
  dotBox: { width: 8, height: 8 },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.danger },
  dotRing: { backgroundColor: colors.danger },
  card: {
    padding: spacing.xs,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadows.floating,
  },
  cardBelow: { marginTop: spacing.sm },
  cardAbove: { marginBottom: spacing.sm },
});
