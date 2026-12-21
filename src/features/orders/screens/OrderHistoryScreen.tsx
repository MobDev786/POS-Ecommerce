import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary, Screen } from '../../../components/layout';
import { loadErrorHintKey } from '../../../services/api/loadErrorHint';
import {
  AppText,
  Badge,
  Button,
  EmptyState,
  ORDER_CARD_HEIGHT,
  SegmentedControl,
  SkeletonFill,
  SkeletonOrderCard,
  SkeletonScreen,
  type BadgeTone,
} from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatPrice } from '../../../utils';
import { useTabBarMetrics } from '../../../navigation/tabBarMetrics';
import type { MainTabParamList, RootStackParamList } from '../../../navigation/types';
import type { OrderId } from '../../../types';
import { useAppSelector } from '../../../store/hooks';
import { selectSession } from '../../auth/authSlice';
import { STATUS_ACCEPTED, STATUS_REJECTED } from '../../checkout/hubEvents';
import { useGetCustomerOrdersQuery, useGetOlderCustomerOrdersQuery } from '../api/ordersApi';
import { historyHasMore, nextOlderPage, withOlderOrders } from '../orderPages';
import type { CustomerOrder } from '../customerOrder';
import {
  matchesFilter,
  ORDER_TRACKING_ENABLED,
  ORDERS_FILTERS,
  filterLabel,
  placedOnLabel,
  STATUS_WAITING,
  statusLabel,
  type OrdersFilter,
} from '../orderProgress';
import { useOrdersFeed } from '../useOrdersFeed';
import { selectOrdersInProgress } from '../../ordersInProgress/ordersInProgressSlice';
import { localWaitingOrders, orderKey, ordersFailureView } from '../../ordersInProgress/orderRules';
import { useNow } from '../../ordersInProgress/components/OrdersInProgressList';
import { t } from '../../../i18n/setup';
import { usePullRefresh } from '../../network/usePullRefresh';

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
  const asked = useRoute<RouteProp<MainTabParamList, 'OrdersTab'>>().params?.filter;
  const [filter, setFilter] = useState<OrdersFilter>(asked ?? 'All');
  // A filter asked for on arrival wins over the one left from an earlier visit.
  useEffect(() => {
    if (asked) {
      setFilter(asked);
    }
  }, [asked]);

  const query = useGetCustomerOrdersQuery(undefined, { skip: !session });
  const { refetch: refetchFirst } = query;

  // Older orders, a page at a time as the list reaches its end (0: none asked for yet).
  const [olderPage, setOlderPage] = useState(0);
  const olderQuery = useGetOlderCustomerOrdersQuery(olderPage, { skip: !session || olderPage < 2 });
  const older = olderPage >= 2 ? olderQuery.data : undefined;
  const hasMore = historyHasMore(query.data?.length ?? 0, older);
  const loadingMore = olderPage >= 2 && olderQuery.isFetching;
  const moreFailed = olderPage >= 2 && olderQuery.isError && !olderQuery.isFetching;
  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore || moreFailed || !query.isSuccess) {
      return;
    }
    setOlderPage(nextOlderPage(older));
  }, [hasMore, loadingMore, moreFailed, query.isSuccess, older]);
  const retryMore = olderQuery.refetch;
  // A refresh starts again from the first page.
  const refetch = useCallback(() => {
    setOlderPage(0);
    return refetchFirst();
  }, [refetchFirst]);

  useOrdersFeed(Boolean(session), refetch);
  // Pull to refresh shows the skeleton until the orders are back.
  const { refreshing, onRefresh } = usePullRefresh(refetch);

  // Orders placed on this phone and still with the restaurant, shown at once
  // even before the server's list has them; they leave once answered or timed out (5 minutes).
  const inProgress = useAppSelector(selectOrdersInProgress);
  const now = useNow();
  const waiting = useMemo(
    () => localWaitingOrders(inProgress, (query.data ?? []).map(order => order.key), now),
    [inProgress, query.data, now],
  );
  const local = useMemo(() => new Set(waiting.map(order => order.key)), [waiting]);
  // The server's list failed: the page stays, with the failure as a notice
  // above orders still waiting here, or as a panel where the list would be.
  const failure = ordersFailureView(query.isError, waiting.length);

  const openOrder = useCallback(
    (order: CustomerOrder) =>
      local.has(order.key)
        ? navigation.navigate('WaitingForRestaurant', { keys: [orderKey(order.siteHash, order.orderId)] })
        : navigation.navigate('OrderDetail', { orderKey: order.key }),
    [navigation, local],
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
        {t('orders.hero.eyebrow')}
      </AppText>
      <AppText variant="h1" style={styles.title}>
        {t('app.orders.myOrders')}
      </AppText>
      <AppText variant="body" color="textMuted">
        {t('app.orders.subtitle')}
      </AppText>
    </View>
  );

  if (!session) {
    return (
      <Screen edges={['top']}>
        <View style={[styles.content, styles.signedOut]}>
          {header}
          <View style={[styles.signedOutBody, { paddingBottom: clearance }]}>
            <EmptyState
              icon="user"
              title={t('orders.signedOut.title')}
              body={t('orders.signedOut.message')}
              actionLabel={t('orders.signedOut.action')}
              onAction={() => navigation.navigate('SignIn')}
            />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <QueryBoundary
        {...query}
        data={query.isError ? query.data ?? [] : query.data && withOlderOrders(query.data, older)}
        isError={false}
        refreshing={refreshing}
        skeleton={<HistorySkeleton header={header} />} errorTitle={t('orders.loadErrorTitle')}>
        {listed => {
          const orders = [...waiting, ...listed];
          return (
            <FlatList
              data={orders.filter(order => matchesFilter(order, filter))}
              renderItem={renderOrder}
              keyExtractor={order => order.key}
              contentContainerStyle={[styles.content, styles.grow, { paddingBottom: clearance + spacing.xxl }]}
              ItemSeparatorComponent={Separator}
              showsVerticalScrollIndicator={false}
              onEndReached={loadMore}
              onEndReachedThreshold={0.5}
              ListFooterComponent={
                loadingMore ? (
                  <ActivityIndicator color={colors.accent} style={styles.more} />
                ) : moreFailed ? (
                  <View style={styles.more}>
                    <Button
                      label={t('restaurantPage.tryAgain')}
                      size="sm"
                      variant="secondary"
                      fullWidth={false}
                      onPress={() => {
                        retryMore();
                      }}
                    />
                  </View>
                ) : undefined
              }
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
              }
              ListHeaderComponent={
                <View>
                  {header}
                  {failure === 'notice' ? (
                    <View style={styles.failed} accessibilityRole="alert">
                      <View style={styles.failedCopy}>
                        <AppText variant="bodyStrong">{t('orders.loadErrorTitle')}</AppText>
                        <AppText variant="caption" color="textMuted">
                          {t(loadErrorHintKey(query.error))}
                        </AppText>
                      </View>
                      <Button
                        label={t('restaurantPage.tryAgain')}
                        size="sm"
                        variant="secondary"
                        fullWidth={false}
                        loading={query.isFetching}
                        onPress={() => {
                          refetch();
                        }}
                      />
                    </View>
                  ) : null}
                  {orders.length > 0 || failure === 'panel' ? (
                    <View style={styles.filters}>
                      <SegmentedControl
                        options={ORDERS_FILTERS}
                        value={filter}
                        getLabel={filterLabel}
                        onChange={setFilter}
                        accessibilityLabel={t('app.orders.filterLabel')}
                      />
                    </View>
                  ) : null}
                </View>
              }
              ListEmptyComponent={
                failure === 'panel' ? (
                  <View style={styles.noOrders} accessibilityRole="alert">
                    <EmptyState
                      icon="bag"
                      title={t('orders.loadErrorTitle')}
                      body={t(loadErrorHintKey(query.error))}
                      actionLabel={t('restaurantPage.tryAgain')}
                      onAction={() => {
                        refetch();
                      }}
                    />
                  </View>
                ) : orders.length === 0 ? (
                  <View style={styles.noOrders}>
                    <EmptyState
                      icon="bag"
                      title={t('orders.empty.label')}
                      body={t('orders.empty.message')}
                      actionLabel={t('orders.empty.action')}
                      onAction={() => navigation.navigate('Main', { screen: 'HomeTab' })}
                    />
                  </View>
                ) : (
                  <AppText variant="body" color="textMuted" align="center" style={styles.empty}>
                    {t('app.orders.noMatch')}
                  </AppText>
                )
              }
            />
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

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
      accessibilityLabel={t('app.orders.cardLabel', { code: order.receiptCode, status: label })}
      onPress={() => onPress(order)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.cardTop}>
        <View style={styles.cardCopy}>
          <AppText variant="h3">{t('orders.orderNo', { code: order.receiptCode })}</AppText>
          <AppText variant="caption" color="textSubtle">
            {placedOnLabel(order.placedAt)}
          </AppText>
          {where ? (
            <AppText variant="caption" color="textMuted" numberOfLines={1}>
              {where}
            </AppText>
          ) : null}
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {t('orders.items', { count: itemCount })} · {order.items.map(item => item.name).join(', ')}
          </AppText>
        </View>
        <AppText variant="price">{formatPrice(order.total)}</AppText>
      </View>

      <View style={styles.cardFooter}>
        <Badge label={label} tone={statusTone(order.statusId)} />
        {ORDER_TRACKING_ENABLED ? (
          <Pressable accessibilityRole="button" onPress={() => onTrack(order)} style={styles.secondaryAction}>
            <AppText variant="captionStrong">{t('orders.track')}</AppText>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The real heading, with placeholders only where the orders will go. */
function HistorySkeleton({ header }: { header: React.ReactNode }) {
  return (
    <View style={[styles.content, styles.skeleton]}>
      {header}
      <SkeletonScreen style={styles.skeletonCards}>
        <SkeletonFill
          itemHeight={ORDER_CARD_HEIGHT}
          renderItem={index => <SkeletonOrderCard index={index} />}
        />
      </SkeletonScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  more: { alignItems: 'center', paddingVertical: spacing.lg },
  content: { paddingHorizontal: SCREEN_GUTTER },
  signedOut: { flex: 1 },
  signedOutBody: { flex: 1, justifyContent: 'center' },
  header: { paddingTop: spacing.sm },
  title: { marginTop: spacing.xxs, marginBottom: spacing.xs },
  filters: { marginTop: spacing.lg, marginBottom: spacing.md },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
    padding: spacing.md,
    ...surfaces.card,
  },
  failedCopy: { flex: 1, gap: spacing.xxs },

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
  grow: { flexGrow: 1 },
  noOrders: { flex: 1, justifyContent: 'center' },
  pressed: { opacity: 0.92 },
  skeleton: { flex: 1 },
  skeletonCards: { marginTop: spacing.lg },
});
