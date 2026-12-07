import React, { memo } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Badge, type BadgeTone } from '../../../components/ui';
import { env } from '../../../config/env';
import { colors, radii, spacing } from '../../../theme';
import { IN_PROGRESS } from '../copy';
import { sentAgo, stage, type OrderInProgress, type StageId } from '../orderRules';

const TONE: Record<StageId, BadgeTone> = {
  pending: 'accent',
  slow: 'accent',
  finalizing: 'success',
  confirmed: 'success',
  rejected: 'danger',
  attention: 'danger',
};

const euros = (amount: number) => `€${Number(amount || 0).toFixed(2)}`;

export type OrderRowActions = {
  onRetry(key: string): void;
  onReorder(key: string): void;
  onDismiss(key: string): void;
  onTrack(): void;
};

/** One order in progress: its store, total, number, how long ago, and its stage. */
function OrderInProgressRowBase({ order, now, actions }: { order: OrderInProgress; now: number; actions: OrderRowActions }) {
  const current = stage(order, now);
  const ago = sentAgo(order.createdAt, now);
  const agoText =
    ago.key === 'justNow'
      ? IN_PROGRESS.justNow
      : ago.key === 'minutesAgo'
        ? IN_PROGRESS.minutesAgo(ago.count)
        : IN_PROGRESS.hoursAgo(ago.count);
  const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
  const number = order.receiptCode || String(order.orderId);
  const note =
    current.id === 'slow'
      ? IN_PROGRESS.slowNote
      : current.id === 'rejected'
        ? IN_PROGRESS.rejectedNote
        : current.id === 'attention'
          ? IN_PROGRESS.attentionNote
          : null;
  const canContact = Boolean(env.supportEmail) && (current.id === 'slow' || current.id === 'attention');

  const contact = () =>
    Linking.openURL(
      `mailto:${env.supportEmail}?subject=${encodeURIComponent(`Order #${number}`)}`,
    ).catch(() => undefined);

  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <AppText variant="bodyStrong" numberOfLines={1} style={styles.store}>
          {order.storeName || IN_PROGRESS.theRestaurant}
        </AppText>
        <AppText variant="price">{euros(order.total)}</AppText>
      </View>
      <AppText variant="caption" color="textMuted" numberOfLines={1}>
        {`#${number} · ${IN_PROGRESS.items(itemCount)} · ${agoText}`}
      </AppText>
      <View style={styles.progress}>
        {[1, 2, 3, 4].map(step => (
          <View
            key={step}
            style={[
              styles.segment,
              step < current.step || (step === current.step && current.id === 'confirmed')
                ? styles.done
                : step === current.step
                  ? current.failed || current.id === 'attention'
                    ? styles.failed
                    : styles.current
                  : null,
            ]}
          />
        ))}
      </View>
      <Badge label={IN_PROGRESS.stage[current.id]} tone={TONE[current.id]} style={styles.badge} />
      {note ? (
        <AppText variant="caption" color={current.id === 'slow' ? 'textMuted' : 'danger'}>
          {note}
        </AppText>
      ) : null}

      <View style={styles.actions}>
        {current.id === 'attention' ? (
          <Action label={IN_PROGRESS.actions.retry} primary onPress={() => actions.onRetry(order.key)} />
        ) : null}
        {current.id === 'rejected' ? (
          <Action label={IN_PROGRESS.actions.reorder} primary onPress={() => actions.onReorder(order.key)} />
        ) : null}
        {current.id === 'confirmed' ? (
          <Action label={IN_PROGRESS.actions.track} primary onPress={actions.onTrack} />
        ) : null}
        {canContact ? <Action label={IN_PROGRESS.actions.support} onPress={contact} /> : null}
        {current.id === 'rejected' || current.id === 'confirmed' ? (
          <Action label={IN_PROGRESS.actions.dismiss} onPress={() => actions.onDismiss(order.key)} />
        ) : null}
      </View>
    </View>
  );
}

function Action({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && styles.pressed]}>
      <AppText variant="captionStrong" color={primary ? 'textInverse' : 'text'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs, paddingVertical: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  store: { flex: 1 },
  progress: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
  segment: { flex: 1, height: 4, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
  done: { backgroundColor: colors.success },
  current: { backgroundColor: colors.accent },
  failed: { backgroundColor: colors.danger },
  badge: { alignSelf: 'flex-start', marginTop: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  action: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  actionPrimary: { backgroundColor: colors.primary },
  pressed: { opacity: 0.85 },
});

export const OrderInProgressRow = memo(OrderInProgressRowBase);
