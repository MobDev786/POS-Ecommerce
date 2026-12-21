import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Icon, Skeleton, SkeletonScreen } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatPrice } from '../../../utils';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { selectSession } from '../../auth/authSlice';
import { ordersApi, useGetCustomerOrdersQuery } from '../api/ordersApi';
import { orderDiscount, sameOrderKey } from '../customerOrder';
import { OrderNumberCard } from '../components/OrderNumberCard';
import { OrderTimeline } from '../components/OrderTimeline';
import { isActiveOrder, kitchenStatusLabel, kitchenSteps, orderDetailView, placedOnLabel } from '../orderProgress';
import { CancelReason, OrderStatusPill } from '../components/MyOrderCard';
import { useOrdersFeed } from '../useOrdersFeed';
import { t } from '../../../i18n/setup';

/**
 * One of My orders, from the list the Orders tab loaded, kept live while
 * open: its progress, what was ordered, and what it cost.
 */
export function OrderDetailScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'OrderDetail'>>();
  const session = useAppSelector(selectSession);
  const { firstPageOrder, loaded, refetch } = useGetCustomerOrdersQuery(undefined, {
    skip: !session,
    selectFromResult: ({ data, isSuccess, isError }) => ({
      firstPageOrder: data?.find(candidate => sameOrderKey(candidate.key, params.orderKey)),
      // Without a session there is no list to wait for.
      loaded: isSuccess || isError || !session,
    }),
  });
  useOrdersFeed(Boolean(session), refetch);
  // An older order, from a page My orders loaded as it scrolled.
  const olderOrder = useAppSelector(state =>
    ordersApi.endpoints.getOlderCustomerOrders
      .select(2)(state)
      .data?.orders.find(candidate => sameOrderKey(candidate.key, params.orderKey)),
  );
  const order = firstPageOrder ?? olderOrder;

  const view = orderDetailView({ found: Boolean(order), loaded });
  if (view === 'loading') {
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title={t('tracking.order')} bordered />
        <OrderDetailSkeleton />
      </Screen>
    );
  }
  if (!order) {
    return (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title={t('tracking.order')} bordered />
        <View style={styles.content}>
          <AppText variant="body" color="textMuted">
            {t('app.orders.unavailable')}
          </AppText>
        </View>
      </Screen>
    );
  }

  const where = order.table ?? order.address;
  const discount = orderDiscount(order);

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader title={t('orders.orderNo', { code: order.receiptCode })} subtitle={placedOnLabel(order.placedAt)} bordered />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, styles.progress]}>
          {order.restaurant ? <AppText variant="h2">{order.restaurant}</AppText> : null}
          <View style={styles.statusRow}>
            <AppText variant="h3">{t('orders.currentStatus')}</AppText>
            <OrderStatusPill order={order} />
          </View>
          {order.status === 'Cancelled' && !order.waiting && order.reason ? <CancelReason reason={order.reason} /> : null}
          <OrderNumberCard receiptCode={order.receiptCode} />
          <View style={styles.statusRow}>
            <AppText variant="eyebrow" color="textMuted">
              {t('orders.progress')}
            </AppText>
            {isActiveOrder(order) ? (
              <View style={styles.live}>
                <View style={styles.liveDot} />
                <AppText variant="label" color="accentPressed">
                  {t('restaurantsListing.live')}
                </AppText>
              </View>
            ) : null}
          </View>
          <OrderTimeline steps={kitchenSteps(order)} />
        </View>

        <View style={styles.card}>
          <AppText variant="h3" style={styles.blockTitle}>
            {t('app.orders.items')}
          </AppText>
          {order.items.map(item => (
            <View key={item.id} style={styles.item}>
              <View style={styles.itemRow}>
                <AppText variant="captionStrong" color="textAccent">
                  {item.quantity}×
                </AppText>
                <AppText variant="body" style={styles.itemName}>
                  {item.name}
                </AppText>
                <AppText variant="price">{formatPrice(item.price)}</AppText>
              </View>
              {item.note ? (
                <AppText variant="caption" color="textMuted" style={styles.itemExtra}>
                  {item.note}
                </AppText>
              ) : null}
              {item.discount > 0 ? (
                <View style={[styles.itemRow, styles.itemExtra]}>
                  <AppText variant="caption" color="success" style={styles.itemName}>
                    {item.promotionName ?? t('orders.discount')}
                  </AppText>
                  <AppText variant="caption" color="success">
                    −{formatPrice(item.discount)}
                  </AppText>
                </View>
              ) : null}
              {item.status ? (
                <AppText variant="caption" color="textAccent" style={styles.itemExtra}>
                  {kitchenStatusLabel(item.status)}
                </AppText>
              ) : null}
            </View>
          ))}

          <View style={styles.divider} />
          {discount > 0 ? <TotalRow label={t('orders.discount')} value={`−${formatPrice(discount)}`} saving /> : null}
          <TotalRow label={t('checkout.delivery')} value={formatPrice(order.deliveryFee)} />
          <TotalRow label={t('checkout.total')} value={formatPrice(order.total)} emphasis />
        </View>

        {where ? (
          <View style={styles.card}>
            <View style={styles.metaRow}>
              <Icon name={order.table ? 'store' : 'pin'} size={17} color={colors.accentPressed} />
              <AppText variant="body" style={styles.itemName}>
                {where}
              </AppText>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/** The page's own cards, empty: status and progress, items and totals, the address. */
function OrderDetailSkeleton() {
  return (
    <SkeletonScreen style={styles.content}>
      <View style={styles.skeletonCards}>
        <View style={[styles.card, styles.progress]}>
          <View style={styles.statusRow}>
            <Skeleton width="40%" height={18} />
            <Skeleton width={96} height={24} radius={radii.pill} />
          </View>
          <Skeleton height={64} radius={radii.lg} />
          {[0, 1, 2, 3, 4].map(step => (
            <View key={step} style={styles.metaRow}>
              <Skeleton width={28} height={28} radius={radii.pill} />
              <Skeleton width={step % 2 ? '45%' : '60%'} height={14} />
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Skeleton width="30%" height={18} style={styles.blockTitle} />
          {[0, 1, 2].map(item => (
            <View key={item} style={[styles.itemRow, styles.item]}>
              <Skeleton width={22} height={14} />
              <Skeleton width={item === 1 ? '45%' : '60%'} height={14} style={styles.itemName} />
              <Skeleton width={56} height={14} />
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Skeleton width="25%" height={14} />
            <Skeleton width={56} height={14} />
          </View>
          <View style={styles.totalRow}>
            <Skeleton width="20%" height={18} />
            <Skeleton width={72} height={18} />
          </View>
        </View>

        <View style={[styles.card, styles.metaRow]}>
          <Skeleton width={18} height={18} radius={radii.pill} />
          <Skeleton width="70%" height={14} />
        </View>
      </View>
    </SkeletonScreen>
  );
}

function TotalRow({
  label,
  value,
  emphasis = false,
  saving = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  saving?: boolean;
}) {
  return (
    <View style={styles.totalRow}>
      <AppText variant={emphasis ? 'h3' : 'body'} color={saving ? 'success' : emphasis ? 'text' : 'textMuted'}>
        {label}
      </AppText>
      <AppText variant={emphasis ? 'priceLarge' : 'price'} color={saving ? 'success' : undefined}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: SCREEN_GUTTER, paddingBottom: spacing.huge, gap: spacing.lg },
  card: {
    padding: spacing.lg,
    ...surfaces.card,
  },
  progress: { gap: spacing.lg },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  blockTitle: { marginBottom: spacing.md },
  item: { paddingVertical: spacing.sm, gap: spacing.xxs },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemName: { flex: 1 },
  itemExtra: { marginLeft: spacing.xl },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginVertical: spacing.md },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.xxs },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  live: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  liveDot: { width: 6, height: 6, borderRadius: radii.pill, backgroundColor: colors.accent },
  skeletonCards: { gap: spacing.lg },
});
