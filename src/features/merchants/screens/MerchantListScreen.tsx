import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary, Screen } from '../../../components/layout';
import {
  AppText,
  IconButton,
  SearchBar,
  SegmentedControl,
  Skeleton,
  SkeletonFill,
  SkeletonScreen,
  SkeletonStoreCard,
  STORE_CARD_HEIGHT,
} from '../../../components/ui';
import { colors, SCREEN_GUTTER, spacing } from '../../../theme';
import { useTabBarMetrics } from '../../../navigation/tabBarMetrics';
import type { Merchant, MerchantKind } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { useGetMerchantsQuery } from '../api/merchantsApi';
import { useGetBusinessTypesQuery } from '../../home/api/homeApi';
import { findCategoryByLink } from '../../../services/remote/mappers/stores';
import { MerchantCard } from '../../home/components/MerchantCard';
import { CategoryVenueList } from '../components/CategoryVenueList';
import { useFavourites } from '../../favourites/useFavourites';
import { t } from '../../../i18n/setup';
import { usePullRefresh } from '../../network/usePullRefresh';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const FILTERS = ['All', 'Open now', 'Free delivery', 'Top rated'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_KEYS: Record<Filter, string> = {
  All: 'brand.filter.all',
  'Open now': 'brand.filter.openNow',
  'Free delivery': 'brand.freeDelivery',
  'Top rated': 'brand.sort.topRated',
};
const filterLabel = (filter: Filter) => t(FILTER_KEYS[filter]);

/** The list's words, in the current language. */
const copyFor = (kind: MerchantKind) =>
  kind === 'market'
    ? {
        eyebrow: t('markets.discoverNearby'),
        title: t('market.allMarkets'),
        subtitle: t('app.stores.marketsSubtitle'),
        search: t('app.stores.searchMarkets'),
        nearby: (count: number) => t('app.stores.marketsNearby', { count }),
      }
    : {
        eyebrow: t('markets.discoverNearby'),
        title: t('app.stores.allRestaurants'),
        subtitle: t('app.stores.restaurantsSubtitle'),
        search: t('app.stores.searchRestaurants'),
        nearby: (count: number) => t('app.stores.restaurantsNearby', { count }),
      };

export type MerchantListScreenProps = {
  /** Supplied when mounted as a tab, which carries no route params. */
  kind?: MerchantKind;
};

/** Browse every merchant of one kind. Reached from a "See all" or the tab. */
export function MerchantListScreen({ kind: kindProp }: MerchantListScreenProps = {}) {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<RootStackParamList, 'MerchantList'>>();
  const [filter, setFilter] = useState<Filter>('All');
  const { clearance } = useTabBarMetrics();

  // Mounted as a tab it has no back button and must clear the tab bar;
  // pushed onto the stack it needs the reverse of both.
  const isTab = kindProp !== undefined;
  // A /category/<slug or id> link names its category by the list Home shows
  // (GetBusinessTypes, one cached query); a tap from Home already carries it.
  const categoryLink = isTab ? undefined : route.params?.categoryLink;
  const routeCategoryId = isTab ? undefined : route.params?.categoryId;
  const typesQuery = useGetBusinessTypesQuery(undefined, {
    skip: categoryLink === undefined && (routeCategoryId === undefined || route.params?.title !== undefined),
  });
  const linked = categoryLink !== undefined ? findCategoryByLink(typesQuery.data ?? [], categoryLink) : undefined;
  const known =
    linked ?? (routeCategoryId !== undefined ? typesQuery.data?.find(type => type.id === routeCategoryId) : undefined);

  const kind = kindProp ?? linked?.kind ?? route.params?.kind ?? 'restaurant';
  // A category tapped on Home opens the web's category page instead.
  const categoryId = linked?.id ?? routeCategoryId;
  const query = useGetMerchantsQuery({ kind, categoryId }, { skip: categoryId !== undefined || categoryLink !== undefined });
  const { refreshing, onRefresh } = usePullRefresh(query.refetch);
  const copy = copyFor(kind);
  const title = (isTab ? undefined : route.params?.title) ?? known?.name ?? copy.title;

  const openMerchant = useCallback(
    (merchant: Merchant) => navigation.navigate('Merchant', { merchantId: merchant.id }),
    [navigation],
  );
  const { isFavourite, toggle } = useFavourites();
  const toggleStore = useCallback((merchant: Merchant) => toggle({ type: 'store', merchant }), [toggle]);

  const renderMerchant = useCallback<ListRenderItem<Merchant>>(
    ({ item }) => (
      <View style={styles.rowGutter}>
        <MerchantCard
          merchant={item}
          layout="wide"
          onPress={openMerchant}
          isFavourite={isFavourite('store', item.id)}
          onToggleFavourite={toggleStore}
        />
      </View>
    ),
    [openMerchant, isFavourite, toggleStore],
  );

  // The heading, search and filters are known before the stores arrive, so
  // they show at once; only the count and the cards wait.
  const renderHeader = (count: number | null) => (
    <View style={styles.header}>
      {isTab ? null : (
        <IconButton
          name="arrowLeft"
          accessibilityLabel={t('reservationPage.goBack')}
          variant="outline"
          size={40}
          style={styles.back}
          onPress={navigation.goBack}
        />
      )}
      <AppText variant="eyebrow" color="textAccent">
        {copy.eyebrow}
      </AppText>
      <AppText variant="h1" style={styles.title}>
        {title}
      </AppText>
      <AppText variant="body" color="textMuted">
        {copy.subtitle}
      </AppText>

      <SearchBar
        placeholder={copy.search}
        onPress={() => navigation.navigate('Search')}
        style={styles.search}
      />

      {/* Bled out to the screen edges so the track can run past
          the gutter rather than wrapping onto a second line and
          pushing the merchants down. */}
      <View style={styles.filters}>
        <SegmentedControl
          options={FILTERS}
          value={filter}
          onChange={setFilter}
          getLabel={filterLabel}
          accessibilityLabel={t('app.stores.filterMerchants')}
        />
      </View>

      {count === null ? (
        <Skeleton width={120} height={14} style={styles.count} />
      ) : (
        <AppText variant="captionStrong" color="textMuted" style={styles.count}>
          {copy.nearby(count)}
        </AppText>
      )}
    </View>
  );

  if (categoryLink !== undefined && !linked) {
    const stillLooking = typesQuery.isLoading || typesQuery.isFetching;
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={styles.header}>
          <IconButton
            name="arrowLeft"
            accessibilityLabel={t('reservationPage.goBack')}
            variant="outline"
            size={40}
            style={styles.back}
            onPress={navigation.goBack}
          />
          {stillLooking ? (
            <Skeleton width="60%" height={28} />
          ) : (
            <AppText variant="h3">
              {typesQuery.isError ? t('app.home.categoriesFailed') : t('restaurantsListing.categoryNotFound')}
            </AppText>
          )}
        </View>
      </Screen>
    );
  }

  if (categoryId !== undefined) {
    return (
      <Screen edges={['top', 'bottom']}>
        <CategoryVenueList
          categoryId={categoryId}
          eyebrow={copy.eyebrow}
          title={title}
          initialTag={route.params?.tag}
        />
      </Screen>
    );
  }

  return (
    <Screen edges={isTab ? ['top'] : ['top', 'bottom']}>
      <QueryBoundary {...query} refetch={onRefresh} refreshing={refreshing} skeleton={<ListSkeleton header={renderHeader(null)} />}>
        {merchants => {
          const visible = merchants.filter(merchant => {
            switch (filter) {
              case 'Open now':
                return merchant.isOpen;
              case 'Free delivery':
                return merchant.deliveryFee === 0;
              case 'Top rated':
                return merchant.rating >= 9;
              default:
                return true;
            }
          });

          return (
            <FlatList
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
              data={visible}
              renderItem={renderMerchant}
              keyExtractor={merchant => merchant.id}
              contentContainerStyle={[
                styles.content,
                isTab ? { paddingBottom: clearance + spacing.xxl } : null,
              ]}
              ItemSeparatorComponent={Separator}
              showsVerticalScrollIndicator={false}
              ListHeaderComponent={renderHeader(visible.length)}
            />
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

function ListSkeleton({ header }: { header: React.ReactNode }) {
  return (
    <View style={styles.skeleton}>
      {header}
      <SkeletonScreen>
        <SkeletonFill
          itemHeight={STORE_CARD_HEIGHT}
          gap={spacing.lg}
          style={styles.rowGutter}
          renderItem={index => <SkeletonStoreCard index={index} />}
        />
      </SkeletonScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.huge },
  header: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  title: { marginTop: spacing.xxs, marginBottom: spacing.xs },
  back: { marginBottom: spacing.sm },
  search: { marginTop: spacing.lg },
  filters: { marginTop: spacing.md },
  count: { marginTop: spacing.lg },
  rowGutter: { paddingHorizontal: SCREEN_GUTTER },
  separator: { height: spacing.lg },
  skeleton: { flex: 1 },
});
