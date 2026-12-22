import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Badge, Button, Icon, type IconName } from '../../../components/ui';
import { colors, radii, spacing, surfaces } from '../../../theme';
import { formatPrice } from '../../../utils';
import type { CustomerOrder } from '../customerOrder';
import {
  isActiveOrder,
  kitchenStatusLabel,
  kitchenTone,
  miniProgressStages,
  miniProgressStep,
  placedOnLabel,
} from '../orderProgress';
import { t } from '../../../i18n/setup';

/**
 * One of My orders, as the web's card: where from and when, its status, a
 * banner to track it while the kitchen has it, how far it is, what was
 * ordered, and the total.
 */

const SHOWN_ITEMS = 3;

/** The status pill: the restaurant's wait, or the kitchen's status. */
export function OrderStatusPill({ order }: { order: CustomerOrder }) {
  return order.waiting ? (
    <Badge label={order.statusName ?? t('app.orders.waiting')} tone="neutral" />
  ) : (
    <Badge label={kitchenStatusLabel(order.status)} tone={kitchenTone(order.status)} />
  );
}

/** Why the store cancelled the order, when it said. */
export function CancelReason({ reason }: { reason: string }) {
  return (
    <View style={styles.reason} accessibilityRole="text">
      <AppText variant="captionStrong" color="danger">
        {t('orders.rejectedByStore')}
      </AppText>
      <AppText variant="caption" color="danger">
        {t('orders.reason', { reason })}
      </AppText>
    </View>
  );
}

/**
 * Placed → Preparing → Ready → Out for delivery (or brought to the table,
 * for a table order), while the order is going.
 */
function MiniProgress({ stages, step }: { stages: readonly string[]; step: number }) {
  return (
    <View style={styles.mini}>
      {stages.map((label, index) => {
        const reached = index <= step;
        const current = index === step;
        return (
          <React.Fragment key={index}>
            <View style={styles.miniStage}>
              <View style={[styles.miniDot, current ? styles.miniCurrent : reached ? styles.miniDone : styles.miniTodo]}>
                {reached && !current ? (
                  <Icon name="check" size={12} color={colors.textInverse} />
                ) : (
                  <AppText variant="label" color={current ? 'text' : 'textSubtle'}>
                    {index + 1}
                  </AppText>
                )}
              </View>
              <AppText
                variant="label"
                color={reached ? 'text' : 'textSubtle'}
                numberOfLines={3}
                align="center"
                style={styles.miniLabel}>
                {label}
              </AppText>
            </View>
            {index < stages.length - 1 ? (
              <View style={[styles.miniLine, index < step && styles.miniLineDone]} />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

function bannerOf(order: CustomerOrder): { icon: IconName; title: string } {
  switch (order.status) {
    case 'Out for delivery':
      return { icon: 'bike', title: t('orders.card.onTheWay') };
    case 'Ready':
      return { icon: 'bag', title: t('orders.card.ready') };
    default:
      return { icon: 'clock', title: t('orders.card.preparing') };
  }
}

function MyOrderCardBase({
  order,
  onPress,
  onTrack,
}: {
  order: CustomerOrder;
  onPress: (order: CustomerOrder) => void;
  onTrack: (order: CustomerOrder) => void;
}) {
  const active = isActiveOrder(order);
  const step = miniProgressStep(order);
  const banner = bannerOf(order);
  const label = order.waiting ? order.statusName ?? t('app.orders.waiting') : kitchenStatusLabel(order.status);
  const where = order.table ?? order.address;
  const shown = order.items.slice(0, SHOWN_ITEMS);
  const hidden = order.items.length - shown.length;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('app.orders.cardLabel', { code: order.receiptCode, status: label })}
      onPress={() => onPress(order)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View
        style={[
          styles.strip,
          order.status === 'Delivered' && !order.waiting
            ? styles.stripDone
            : order.status === 'Cancelled'
              ? styles.stripCancelled
              : null,
        ]}
      />

      <View style={styles.head}>
        <View style={styles.tile}>
          <Icon name="store" size={20} color={colors.accentPressed} />
        </View>
        <View style={styles.headCopy}>
          <AppText variant="h3" numberOfLines={1}>
            {order.restaurant ?? t('orders.orderNo', { code: order.receiptCode })}
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {order.restaurant ? `${t('orders.orderNo', { code: order.receiptCode })} · ` : ''}
            {placedOnLabel(order.placedAt)}
          </AppText>
        </View>
        <OrderStatusPill order={order} />
      </View>

      {active ? (
        <View style={styles.banner}>
          <View style={styles.bannerIcon}>
            <Icon name={banner.icon} size={17} color={colors.accentBright} />
          </View>
          <View style={styles.bannerCopy}>
            <AppText variant="captionStrong">{banner.title}</AppText>
            <AppText variant="caption" color="textMuted">
              {t('orders.card.keepUpdated')}
            </AppText>
          </View>
          <Button
            label={t('orders.track')}
            size="sm"
            fullWidth={false}
            iconRight="arrowRight"
            onPress={() => onTrack(order)}
          />
        </View>
      ) : null}

      {step !== null ? <MiniProgress stages={miniProgressStages(order)} step={step} /> : null}

      {order.status === 'Cancelled' && !order.waiting && order.reason ? <CancelReason reason={order.reason} /> : null}

      <View style={styles.lines}>
        {shown.map(item => (
          <View key={item.id} style={styles.line}>
            <View style={styles.lineCopy}>
              <AppText variant="caption" numberOfLines={1}>
                {item.quantity} × {item.name}
              </AppText>
              {item.note ? (
                <AppText variant="label" color="textMuted" numberOfLines={1}>
                  {item.note}
                </AppText>
              ) : null}
            </View>
            <AppText variant="priceSmall">{item.price > 0 ? formatPrice(item.price - item.discount) : '—'}</AppText>
          </View>
        ))}
        {hidden > 0 ? (
          <AppText variant="caption" color="textMuted" style={styles.more}>
            {t('orders.moreItems', { count: hidden })}
          </AppText>
        ) : null}
        {/* Served at the table: there is no delivery to charge for. */}
        {order.table ? null : (
          <View style={[styles.line, styles.dashed]}>
            <View style={styles.feeLabel}>
              <Icon name="bike" size={14} color={colors.textMuted} />
              <AppText variant="caption">{t('orders.deliveryFee')}</AppText>
            </View>
            <AppText variant="priceSmall">
              {order.deliveryFee > 0 ? formatPrice(order.deliveryFee) : t('orders.free')}
            </AppText>
          </View>
        )}
      </View>

      <View style={styles.facts}>
        <Fact
          icon={order.table ? 'store' : 'pin'}
          label={order.table ? t('reservationPage.tableLabel') : t('restaurantPage.delivery')}
          value={where ?? '—'}
        />
        <Fact icon="card" label={t('orders.payment')} value={order.payment ?? '—'} />
      </View>

      <View style={styles.foot}>
        <View>
          <AppText variant="eyebrow" color="textMuted">
            {t('checkout.total')}
          </AppText>
          <AppText variant="priceLarge">{formatPrice(order.total)}</AppText>
        </View>
        <Button
          label={t('orders.viewDetails')}
          size="sm"
          variant="primary"
          fullWidth={false}
          iconRight="chevronRight"
          onPress={() => onPress(order)}
        />
      </View>
    </Pressable>
  );
}

function Fact({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <View style={styles.factLabel}>
        <Icon name={icon} size={12} color={colors.textMuted} />
        <AppText variant="label" color="textMuted" style={styles.upper}>
          {label}
        </AppText>
      </View>
      <AppText variant="captionStrong" numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

export const MyOrderCard = memo(MyOrderCardBase);

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    paddingTop: spacing.lg + 3,
    gap: spacing.lg,
    overflow: 'hidden',
    ...surfaces.card,
  },
  pressed: { opacity: 0.94 },
  strip: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: colors.accent },
  stripDone: { backgroundColor: colors.success },
  stripCancelled: { backgroundColor: colors.danger },

  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: {
    width: 44,
    height: 44,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
  },
  headCopy: { flex: 1, gap: spacing.xxs },

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.accentSoft,
    backgroundColor: colors.accentSurface,
  },
  bannerIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  bannerCopy: { flex: 1, gap: spacing.xxs },

  mini: { flexDirection: 'row', alignItems: 'flex-start' },
  miniStage: { alignItems: 'center', width: 64 },
  miniDot: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  miniDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  miniCurrent: { backgroundColor: colors.accentBright, borderColor: colors.accentSoft, borderWidth: 4 },
  miniTodo: { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
  miniLabel: { marginTop: spacing.xs },
  miniLine: {
    flex: 1,
    height: 2,
    marginTop: 13,
    marginHorizontal: -spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },
  miniLineDone: { backgroundColor: colors.primary },

  reason: {
    gap: spacing.xxs,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.dangerSurface,
    backgroundColor: colors.dangerSurface,
  },

  lines: { gap: spacing.sm },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lineCopy: { flex: 1 },
  dashed: { borderStyle: 'dashed' },
  feeLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  more: { paddingLeft: spacing.xs },

  facts: { flexDirection: 'row', gap: spacing.sm },
  fact: {
    flex: 1,
    gap: spacing.xxs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  factLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  upper: { textTransform: 'uppercase' },

  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
});
