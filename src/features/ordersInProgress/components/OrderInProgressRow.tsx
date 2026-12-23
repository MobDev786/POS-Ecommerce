import React, { memo, useEffect } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AppText, Icon, type IconName } from '../../../components/ui';
import { env } from '../../../config/env';
import { colors, radii, spacing } from '../../../theme';
import { IN_PROGRESS, storeCopy } from '../copy';
import { merchantFlow } from '../../orders/orderFlow';
import { rowActions, sentAgo, stage, type OrderInProgress, type RowAction, type StageId } from '../orderRules';

/** Each stage's look, as on the web: icon, chip colours, and whether it is still moving. */
const LOOK: Record<
  StageId,
  { icon: IconName | 'spinner'; chip: string; chipText: string; dot: string; busy?: boolean }
> = {
  pending: { icon: 'store', chip: colors.accentSoft, chipText: colors.text, dot: colors.danger, busy: true },
  slow: { icon: 'clock', chip: colors.accentSoft, chipText: colors.text, dot: colors.danger, busy: true },
  finalizing: { icon: 'spinner', chip: colors.successSurface, chipText: colors.success, dot: colors.success, busy: true },
  confirmed: { icon: 'check', chip: colors.successSurface, chipText: colors.success, dot: colors.success },
  rejected: { icon: 'close', chip: colors.dangerSurface, chipText: colors.danger, dot: colors.danger },
  attention: { icon: 'bell', chip: colors.dangerSurface, chipText: colors.danger, dot: colors.danger },
};

const euros = (amount: number) => `€${Number(amount || 0).toFixed(2)}`;

export type OrderRowActions = {
  onRetry(key: string): void;
  onReorder(key: string): void;
  onDismiss(key: string): void;
  onTrack(): void;
  /** Opens the order's progress; without it the row is not a button. */
  onOpen?(order: OrderInProgress): void;
};

/** The chip's dot, pulsing while the order is still moving. */
function Dot({ color, busy }: { color: string; busy: boolean }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (busy && !reduceMotion) {
      opacity.value = withRepeat(withTiming(0.35, { duration: 900 }), -1, true);
    } else {
      cancelAnimation(opacity);
      opacity.value = 1;
    }
    return () => cancelAnimation(opacity);
  }, [busy, reduceMotion, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

/**
 * One order in progress, as the web shows it: the stage's icon; store and
 * total; number, items and how long ago; the stage chip; a note when slow or
 * failed; and what can be done about it.
 */
function OrderInProgressRowBase({ order, now, actions }: { order: OrderInProgress; now: number; actions: OrderRowActions }) {
  const current = stage(order, now);
  const copy = storeCopy(merchantFlow(order.merchantId));
  const stageLabel = current.timedOut ? IN_PROGRESS.stage.timedOut : copy.stage(current.id);
  const look = LOOK[current.id];
  const ago = sentAgo(order.createdAt, now);
  const agoText =
    ago.key === 'justNow'
      ? IN_PROGRESS.justNow
      : ago.key === 'minutesAgo'
        ? IN_PROGRESS.minutesAgo(ago.count)
        : IN_PROGRESS.hoursAgo(ago.count);
  const itemCount = order.items.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  const number = order.receiptCode || String(order.orderId);
  const store = order.storeName || copy.theRestaurant;
  const meta = [`#${number}`, itemCount > 0 ? IN_PROGRESS.items(itemCount) : null, agoText].filter(Boolean).join(' · ');
  const note =
    current.id === 'slow'
      ? IN_PROGRESS.slowNote
      : current.id === 'rejected'
        ? IN_PROGRESS.rejectedNote
        : current.id === 'attention'
          ? IN_PROGRESS.attentionNote
          : null;
  const buttons = rowActions(current.id, {
    hasItems: order.items.length > 0,
    canContact: Boolean(env.supportEmail),
  });

  const contact = () =>
    Linking.openURL(`mailto:${env.supportEmail}?subject=${encodeURIComponent(`Order #${number}`)}`).catch(
      () => undefined,
    );
  const run: Record<RowAction, () => void> = {
    retry: () => actions.onRetry(order.key),
    reorder: () => actions.onReorder(order.key),
    track: actions.onTrack,
    support: contact,
    dismiss: () => actions.onDismiss(order.key),
  };
  const open = actions.onOpen ? () => actions.onOpen?.(order) : undefined;

  return (
    <Pressable
      disabled={!open}
      onPress={open}
      accessibilityRole={open ? 'button' : undefined}
      accessibilityLabel={`${store}, ${euros(order.total)}, ${meta}, ${stageLabel}`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={[styles.mark, { backgroundColor: look.chip }]}>
        {look.icon === 'spinner' ? (
          <ActivityIndicator size="small" color={look.chipText} />
        ) : (
          <Icon name={look.icon} size={16} color={look.chipText} />
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <AppText variant="captionStrong" numberOfLines={1} style={styles.store}>
            {store}
          </AppText>
          <AppText variant="captionStrong" style={styles.total}>
            {euros(order.total)}
          </AppText>
        </View>
        <AppText variant="caption" color="textMuted" numberOfLines={1} style={styles.meta}>
          {meta}
        </AppText>
        <View style={[styles.chip, { backgroundColor: look.chip }]}>
          <Dot color={look.dot} busy={Boolean(look.busy)} />
          <AppText variant="captionStrong" style={[styles.chipText, { color: look.chipText }]}>
            {stageLabel}
          </AppText>
        </View>
        {note ? (
          <AppText variant="caption" color={current.id === 'attention' ? 'danger' : 'textMuted'} style={styles.note}>
            {note}
          </AppText>
        ) : null}
        {buttons.length > 0 ? (
          <View style={styles.actions}>
            {buttons.map(button => (
              <Action
                key={button}
                label={IN_PROGRESS.actions[button]}
                kind={button === 'support' ? 'plain' : button === 'dismiss' ? 'quiet' : 'primary'}
                onPress={run[button]}
              />
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function Action({ label, onPress, kind }: { label: string; onPress: () => void; kind: 'primary' | 'plain' | 'quiet' }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.action,
        kind === 'primary' && styles.actionPrimary,
        kind === 'quiet' && styles.actionQuiet,
        pressed && styles.actionPressed,
      ]}>
      <AppText
        variant="captionStrong"
        numberOfLines={1}
        style={[styles.actionText, { color: kind === 'primary' ? colors.accentSurface : kind === 'quiet' ? colors.textSubtle : colors.textMuted }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
  },
  rowPressed: { backgroundColor: colors.accentSurface },
  mark: {
    width: 32,
    height: 32,
    marginTop: 2,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  store: { flex: 1 },
  total: { fontVariant: ['tabular-nums'] },
  meta: { marginTop: 2 },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  dot: { width: 6, height: 6, borderRadius: radii.pill },
  chipText: { fontSize: 10.5, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' },
  note: { marginTop: spacing.sm, lineHeight: 19 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  action: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.pill },
  actionPrimary: { backgroundColor: colors.primary },
  actionQuiet: { marginLeft: 'auto' },
  actionPressed: { opacity: 0.75 },
  actionText: {},
});

export const OrderInProgressRow = memo(OrderInProgressRowBase);
