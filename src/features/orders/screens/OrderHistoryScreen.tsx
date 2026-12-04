import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary, Screen } from '../../../components/layout';
import { AppText, Badge, Button, Icon, SegmentedControl, Skeleton, type BadgeTone } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatPrice, pluralise } from '../../../utils';
import { useTabBarMetrics } from '../../../navigation/tabBarMetrics';
import type { RootStackParamList } from '../../../navigation/types';
import type { OrderId } from '../../../types';
import { useAppSelector } from '../../../store/hooks';
import { selectSession } from '../../auth/authSlice';
import { STATUS_ACCEPTED, STATUS_REJECTED } from '../../checkout/hubEvents';
import { useGetCustomerOrdersQuery } from '../api/ordersApi';
import type { CustomerOrder } from '../customerOrder';
import {
  matchesFilter,
  ORDER_TRACKING_ENABLED,
  ORDERS_FILTERS,
  placedOnLabel,
  STATUS_WAITING,
  statusLabel,
  type OrdersFilter,
} from '../orderProgress';
import { useOrdersFeed } from '../useOrdersFeed';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

export const statusTone = (statusId: number): BadgeTone =>
  statusId === STATUS_WAITING
    ? 'accent'
    : statusId === STATUS_ACCEPTED
      ? 'success'
      : statusId === STATUS_REJECTED
        ? 'danger'
        : 'info';

/**
 * My orders: the signed-in customer's orders as the backend reports them,
 * newest first, kept current by the web's two order hubs while open.
 */
export function OrderHistoryScreen() {
  const navigation = useNavigation<Navigation>();
  const { clearance } = useTabBarMetrics();
  const session = useAppSelector(selectSession);
  const [filter, setFilter] = useState<OrdersFilter>('All');

  const query = useGetCustomerOrdersQuery(undefined, { skip: !session });
  const { refetch } = query;

  useOrdersFeed(Boolean(session), refetch);

  const openOrder = useCallback(
    (order: CustomerOrder) => navigation.navigate('OrderDetail', { orderKey: order.key }),
    [navigation],
  );
  const trackOrder = useCallback(
    (order: CustomerOrder) => navigation.navigate('OrderTracking', { orderId: order.key as OrderId }),
    [navigation],
  );

  const renderOrder = useCallback<ListRenderItem<CustomerOrder>>(
    ({ item }) => <OrderCard order={item} onPress={openOrder} onTrack={trackOrder} />,
    [openOrder, trackOrder],
  );

  const header = (
    <View style={styles.header}>
      <AppText variant="eyebrow" color="textAccent">
        Your account
      </AppText>
      <AppText variant="h1" style={styles.title}>
        My orders
      </AppText>
      <AppText variant="body" color="textMuted">
        Everything you've ordered, newest first.
      </AppText>
    </View>
  );

  if (!session) {
    return (
      <Screen edges={['top']}>
        <View style={[styles.content, styles.signedOut]}>
          {header}
          <AppText variant="body" color="textMuted">
            Sign in to see your orders.
          </AppText>
          <Button label="Sign in" onPress={() => navigation.navigate('SignIn')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <QueryBoundary {...query} skeleton={<HistorySkeleton />} errorTitle="We couldn't load your orders">
        {orders => (
          <FlatList
            data={orders.filter(order => matchesFilter(order, filter))}
            renderItem={renderOrder}
            keyExtractor={order => order.key}
            contentContainerStyle={[styles.content, { paddingBottom: clearance + spacing.xxl }]}
            ItemSeparatorComponent={Separator}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={query.isFetching} onRefresh={() => {
                  refetch();
                }}
                tintColor={colors.accent} />
            }
            ListHeaderComponent={
              <View>
                {header}
                {orders.length > 0 ? (
                  <View style={styles.filters}>
                    <SegmentedControl
                      options={ORDERS_FILTERS}
                      value={filter}
                      onChange={setFilter}
                      accessibilityLabel="Filter orders by status"
                    />
                  </View>
                ) : null}
              </View>
            }
            ListEmptyComponent={
              orders.length === 0 ? (
                <NoOrders onStart={() => navigation.navigate('Main', { screen: 'HomeTab' })} />
              ) : (
                <AppText variant="body" color="textMuted" align="center" style={styles.empty}>
                  No orders match that filter.
                </AppText>
              )
            }
          />
        )}
      </QueryBoundary>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

/** An account that hasn't ordered yet: not an error, so say so and offer a way in. */
function NoOrders({ onStart }: { onStart: () => void }) {
  return (
    <View style={styles.noOrders}>
      <View style={styles.noOrdersIcon}>
        <Icon name="bag" size={28} color={colors.accent} />
      </View>
      <AppText variant="h2" align="center">
        No orders yet
      </AppText>
      <AppText variant="body" color="textMuted" align="center">
        When you order from a restaurant, it will show up here so you can follow it.
      </AppText>
      <Button label="Start an order" fullWidth={false} onPress={onStart} />
    </View>
  );
}

function OrderCard({
  order,
  onPress,
  onTrack,
}: {
  order: CustomerOrder;
  onPress: (order: CustomerOrder) => void;
  onTrack: (order: CustomerOrder) => void;
}) {
  const label = statusLabel(order.statusId, order.statusName);
  const where = order.table ?? order.address;
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.receiptCode}, ${label}`}
      onPress={() => onPress(order)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.cardTop}>
        <View style={styles.cardCopy}>
          <AppText variant="h3">Order #{order.receiptCode}</AppText>
          <AppText variant="caption" color="textSubtle">
            {placedOnLabel(order.placedAt)}
          </AppText>
          {where ? (
            <AppText variant="caption" color="textMuted" numberOfLines={1}>
              {where}
            </AppText>
          ) : null}
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {pluralise(itemCount, 'item')} · {order.items.map(item => item.name).join(', ')}
          </AppText>
        </View>
        <AppText variant="price">{formatPrice(order.total)}</AppText>
      </View>

      <View style={styles.cardFooter}>
        <Badge label={label} tone={statusTone(order.statusId)} />
        {ORDER_TRACKING_ENABLED ? (
          <Pressable accessibilityRole="button" onPress={() => onTrack(order)} style={styles.secondaryAction}>
            <AppText variant="captionStrong">Track</AppText>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

function HistorySkeleton() {
  return (
    <View style={styles.skeletonBody}>
      <Skeleton height={34} width="60%" />
      <Skeleton height={46} radius={10} />
      <Skeleton height={120} radius={14} />
      <Skeleton height={120} radius={14} />
      <Skeleton height={120} radius={14} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SCREEN_GUTTER },
  signedOut: { gap: spacing.lg },
  header: { paddingTop: spacing.sm },
  title: { marginTop: spacing.xxs, marginBottom: spacing.xs },
  filters: { marginTop: spacing.lg, marginBottom: spacing.md },

  card: {
    padding: spacing.md,
    gap: spacing.md,
    ...surfaces.card,
  },
  cardTop: { flexDirection: 'row', gap: spacing.md },
  cardCopy: { flex: 1, gap: spacing.xxs },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secondaryAction: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },

  separator: { height: spacing.md },
  empty: { paddingTop: spacing.xl },
  noOrders: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl, paddingHorizontal: spacing.lg },
  noOrdersIcon: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.92 },
  skeletonBody: { padding: SCREEN_GUTTER, gap: spacing.lg },
});
