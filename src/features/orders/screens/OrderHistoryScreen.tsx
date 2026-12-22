import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary, Screen } from '../../../components/layout';
import { loadErrorHintKey } from '../../../services/api/loadErrorHint';
import {
  AppText,
  Button,
  EmptyState,
  ORDER_CARD_HEIGHT,
  SkeletonFill,
  SkeletonOrderCard,
  SkeletonScreen,
} from '../../../components/ui';
import { colors, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { useTabBarMetrics } from '../../../navigation/tabBarMetrics';
import type { MainTabParamList, RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { selectSession } from '../../auth/authSlice';
import { useGetCustomerOrdersQuery, useGetOlderCustomerOrdersQuery } from '../api/ordersApi';
import { historyHasMore, loadsNextOnItsOwn, nextOlderPage, withOlderOrders } from '../orderPages';
import type { CustomerOrder } from '../customerOrder';
import { filterCounts, matchesFilter, type OrdersFilter } from '../orderProgress';
import { MyOrderCard } from '../components/MyOrderCard';
import { OrderFilterChips } from '../components/OrderFilterChips';
import { useOrdersFeed } from '../useOrdersFeed';
import { selectOrdersInProgress } from '../../ordersInProgress/ordersInProgressSlice';
import {
  localOrders,
  orderDetailKey,
  orderScreen,
  ordersFailureView,
  withLocalOrders,
} from '../../ordersInProgress/orderRules';
import { useNow } from '../../ordersInProgress/components/OrdersInProgressList';
import { t } from '../../../i18n/setup';
import { usePullRefresh } from '../../network/usePullRefresh';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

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
  const hasMore = historyHasMore(older);
  const loadingMore = olderPage >= 2 && olderQuery.isFetching;
  const moreFailed = olderPage >= 2 && olderQuery.isError && !olderQuery.isFetching;
  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore || moreFailed || !query.isSuccess) {
      return;
    }
    setOlderPage(nextOlderPage(older));
  }, [hasMore, loadingMore, moreFailed, query.isSuccess, older]);
  // Pages can be short (2 orders of 10 seen live): too few to scroll, or a page
  // that added none, and the next one is loaded without waiting for a scroll.
  const shownCount = query.data ? withOlderOrders(query.data, older).length : 0;
  useEffect(() => {
    if (query.isSuccess && loadsNextOnItsOwn(shownCount, older?.added, hasMore)) {
      loadMore();
    }
  }, [query.isSuccess, shownCount, older?.added, hasMore, loadMore]);
  const retryMore = olderQuery.refetch;
  // A refresh starts again from the first page.
  const refetch = useCallback(() => {
    setOlderPage(0);
    return refetchFirst();
  }, [refetchFirst]);

  useOrdersFeed(Boolean(session), refetch);
  // Pull to refresh shows the skeleton until the orders are back.
  const { refreshing, onRefresh } = usePullRefresh(refetch);

  // Orders placed on this phone, mixed in by time even before the server's
  // list has them: from Place order until accepted (or 5 minutes unanswered),
  // and once accepted until the server lists them.
  const inProgress = useAppSelector(selectOrdersInProgress);
  const now = useNow();
  const local = useMemo(
    () => localOrders(inProgress, (query.data ?? []).map(order => order.key), now),
    [inProgress, query.data, now],
  );
  // The phone's own order behind each of those rows, to open the right screen.
  const ownOrders = useMemo(
    () => new Map(inProgress.map(order => [orderDetailKey(order).replace(/ /g, '+'), order])),
    [inProgress],
  );
  // The server's list failed: the page stays, with the failure as a notice
  // above the orders from this phone, or as a panel where the list would be.
  const failure = ordersFailureView(query.isError, local.length);

  const openOrder = useCallback(
    (order: CustomerOrder) => {
      const own = local.some(row => row.key === order.key) ? ownOrders.get(order.key.replace(/ /g, '+')) : undefined;
      const screen = own && (own.tableId != null || own.status !== 'confirmed') ? orderScreen(own) : null;
      if (screen?.name === 'WaitingForRestaurant') {
        navigation.navigate('WaitingForRestaurant', screen.params);
      } else if (screen?.name === 'TableOrderSent') {
        navigation.navigate('TableOrderSent', screen.params);
      } else {
        navigation.navigate('OrderDetail', { orderKey: order.key });
      }
    },
    [navigation, local, ownOrders],
  );
  // A table order is followed on its own screen (sent, accepted, at the
  // table), not on the delivery's live map: this phone's copy when it has
  // one, its details otherwise.
  const trackOrder = useCallback(
    (order: CustomerOrder) => {
      const own = ownOrders.get(order.key.replace(/ /g, '+'));
      const screen = own?.tableId != null ? orderScreen(own) : null;
      if (screen?.name === 'TableOrderSent') {
        // The POS's name for the table once the sales log gives one, as the card shows it.
        navigation.navigate('TableOrderSent', { ...screen.params, tableNumber: order.tableNumber });
      } else if (order.table) {
        navigation.navigate('OrderDetail', { orderKey: order.key });
      } else {
        navigation.navigate('LiveOrder', { orderKey: order.key });
      }
    },
    [navigation, ownOrders],
  );

  const renderOrder = useCallback<ListRenderItem<CustomerOrder>>(
    ({ item }) => <MyOrderCard order={item} onPress={openOrder} onTrack={trackOrder} />,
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
          const orders = withLocalOrders(local, listed);
          // All: the server's totalRecords, as the web shows it (every page answer carries it).
          const counts = filterCounts(orders, older?.totalRecords);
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
                      <OrderFilterChips value={filter} counts={counts} onChange={setFilter} />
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


  separator: { height: spacing.md },
  empty: { paddingTop: spacing.xl },
  grow: { flexGrow: 1 },
  noOrders: { flex: 1, justifyContent: 'center' },
  skeleton: { flex: 1 },
  skeletonCards: { marginTop: spacing.lg },
});
