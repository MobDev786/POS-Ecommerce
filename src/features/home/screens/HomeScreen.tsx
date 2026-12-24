import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  type ListRenderItem,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen, HorizontalList } from '../../../components/layout';
import { AppText, Button, SectionHeader, Skeleton, SkeletonScreen, SkeletonStoreCard } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing } from '../../../theme';
import type { Category, CategoryId, Chain, DishCategory, Merchant, Promotion } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { useTabBarMetrics } from '../../../navigation/tabBarMetrics';
import { ACTIVE_ORDER_BAR_HEIGHT, ActiveOrderBar } from '../../checkout/components/ActiveOrderBar';
import { selectOrdersOnCard } from '../../ordersInProgress/ordersInProgressSlice';

import { useGetBusinessTypesQuery, useGetDishCategoriesQuery, useGetHomeFeedQuery } from '../api/homeApi';
import { dishRows } from '../dishRows';
import { RESTAURANT_BUSINESS_TYPES } from '../../../services/remote/staticContent';
import { loadErrorHintKey } from '../../../services/api/loadErrorHint';
import { isUnreachable } from '../../network/unreachable';
import { usePullRefresh } from '../../network/usePullRefresh';
import type { ApiError } from '../../../services/api/baseQuery';
import { CategoryRail } from '../components/CategoryRail';
import { HomeHeader } from '../components/HomeHeader';
import { HeroCarousel } from '../components/HeroCarousel';
import { QuickPromoCard } from '../components/QuickPromoCard';
import { FeatureStrip } from '../components/FeatureStrip';
import { EssentialsGrid } from '../components/EssentialsGrid';
import { DishCategories } from '../components/DishCategories';
import { FinalCta } from '../components/FinalCta';
import { BrandCard, BRAND_CARD_WIDTH } from '../components/BrandCard';
import { MerchantCard, MERCHANT_CARD_WIDTH } from '../components/MerchantCard';
import { essentialName, type EssentialTile } from '../homeContent';
import { useAddressBook } from '../../addresses/addressBook';
import { useFavourites } from '../../favourites/useFavourites';
import { deliverToText } from '../../addresses/addressLabels';
import { AddressPickerSheet } from '../../addresses/components/AddressPickerSheet';
import { t } from '../../../i18n/setup';

/**
 * Each row of the feed is one item in a single virtualized list. Building the
 * screen this way — rather than a ScrollView of everything — means off-screen
 * sections are never mounted, so the feed stays cheap however long it grows.
 *
 * The order is the web storefront's, so a shopper who knows one client can
 * find a row by where it sits in the other.
 */
type Section =
  | { key: 'categories' }
  | { key: 'hero' }
  | { key: 'quickPromos' }
  | { key: 'features' }
  | { key: 'brands' }
  | { key: 'essentials' }
  | { key: 'popular' }
  | { key: 'fastest' }
  | { key: 'dishes' }
  | { key: 'moreDishes' }
  | { key: 'dinner' }
  | { key: 'offers' }
  | { key: 'markets' }
  | { key: 'finalCta' };

type Navigation = NativeStackNavigationProp<RootStackParamList>;

export function HomeScreen() {
  const navigation = useNavigation<Navigation>();
  const { clearance } = useTabBarMetrics();
  const hasOrderCard = useAppSelector(state => selectOrdersOnCard(state).length > 0);

  const [selectedSlug, setSelectedSlug] = useState<string>();

  const { data: feed, isLoading, isError, error, refetch } = useGetHomeFeedQuery();
  // Its own call, so the feed never waits on it; a failure only hides the row.
  const dishQuery = useGetDishCategoriesQuery();
  const dishes = useMemo(() => dishRows(dishQuery.data ?? []), [dishQuery.data]);
  const dishesLoading = dishQuery.isLoading;
  const refetchDishes = dishQuery.refetch;
  // The category rail: cached ten minutes and shared with the category page.
  const typesQuery = useGetBusinessTypesQuery();
  const refetchTypes = typesQuery.refetch;
  const typesFailed = typesQuery.isError;
  // Pull to refresh asks for the rail again only when it failed: the list
  // rarely changes, so a good copy is kept its ten minutes.
  const refreshTypes = useCallback(() => {
    if (typesFailed) {
      refetchTypes();
    }
  }, [typesFailed, refetchTypes]);

  // Pull to refresh asks the server again and shows the skeleton meanwhile.
  const { refreshing, onRefresh: handleRefresh } = usePullRefresh(refetch, refetchDishes, refreshTypes);
  const showSkeleton = isLoading || refreshing;

  /* ---------------------------- interactions ---------------------------- */

  const openMerchant = useCallback(
    (merchant: Merchant) => navigation.navigate('Merchant', { merchantId: merchant.id }),
    [navigation],
  );

  const openChain = useCallback(
    (chain: Chain) => navigation.navigate('Chain', { chainId: chain.id }),
    [navigation],
  );

  /**
   * Each tile carries the kind its merchants are browsed as, so the feed —
   * not this screen — decides whether a category opens menus or a product
   * grid. The id goes along so the list can ask the server for that category.
   */
  const openCategory = useCallback(
    (category: Category) => {
      setSelectedSlug(category.slug);
      navigation.navigate('MerchantList', {
        kind: category.kind,
        categoryId: category.id,
        title: category.name,
      });
    },
    [navigation],
  );

  /**
   * A dish is an item tag: it opens the food places (Restaurant and Café &
   * Food Truck, as on the web) narrowed to the items that carry it.
   */
  const openDish = useCallback(
    (dish: DishCategory) =>
      navigation.navigate('MerchantList', {
        kind: 'restaurant',
        categoryId: String(RESTAURANT_BUSINESS_TYPES[0]) as CategoryId,
        title: dish.name,
        tag: dish.name,
      }),
    [navigation],
  );

  /** The Essentials tiles are shops, so they open the market list. */
  const openEssential = useCallback(
    (tile: EssentialTile) =>
      navigation.navigate('MerchantList', {
        kind: 'market',
        categoryId: String(tile.businessTypeID) as CategoryId,
        title: essentialName(tile),
      }),
    [navigation],
  );

  const openRestaurants = useCallback(
    () => navigation.navigate('MerchantList', { kind: 'restaurant' }),
    [navigation],
  );

  const openMarkets = useCallback(
    () => navigation.navigate('MerchantList', { kind: 'market' }),
    [navigation],
  );

  const openPromotion = useCallback(
    (promotion: Promotion) => {
      if (promotion.target.type === 'merchant') {
        navigation.navigate('Merchant', { merchantId: promotion.target.id });
        return;
      }

      const category = feed?.categories.find(
        candidate => candidate.id === promotion.target.id,
      );
      navigation.navigate('MerchantList', {
        kind: category?.kind ?? 'market',
        categoryId: promotion.target.id,
      });
    },
    [feed, navigation],
  );

  const openSearch = useCallback(() => navigation.navigate('Search'), [navigation]);
  const [addressesOpen, setAddressesOpen] = useState(false);
  const { defaultAddress } = useAddressBook();
  const { isFavourite, toggle } = useFavourites();
  const toggleStore = useCallback((merchant: Merchant) => toggle({ type: 'store', merchant }), [toggle]);
  const deliverTo = deliverToText(defaultAddress, feed?.deliverTo ?? '—');
  const openAddressPicker = useCallback(() => setAddressesOpen(true), []);
  const closeAddressPicker = useCallback(() => setAddressesOpen(false), []);

  /* ------------------------------ rendering ----------------------------- */

  const sections = useMemo<Section[]>(
    () => [
      { key: 'categories' },
      { key: 'hero' },
      { key: 'quickPromos' },
      { key: 'features' },
      { key: 'brands' },
      { key: 'essentials' },
      { key: 'popular' },
      { key: 'fastest' },
      { key: 'dishes' },
      { key: 'dinner' },
      { key: 'offers' },
      { key: 'moreDishes' },
      { key: 'markets' },
      { key: 'finalCta' },
    ],
    [],
  );

  const renderMerchantRow = useCallback<ListRenderItem<Merchant>>(
    ({ item }) => (
      <MerchantCard
        merchant={item}
        onPress={openMerchant}
        isFavourite={isFavourite('store', item.id)}
        onToggleFavourite={toggleStore}
      />
    ),
    [openMerchant, isFavourite, toggleStore],
  );

  /** The four restaurant rows differ only in their heading and their data. */
  const merchantRow = useCallback(
    (
      eyebrow: string | undefined,
      title: string,
      data: readonly Merchant[],
      onSeeAll: () => void,
    ) => (
      <>
        <SectionHeader
          eyebrow={eyebrow}
          title={title}
          actionLabel={t('home.restaurantRows.seeAll')}
          onActionPress={onSeeAll}
        />
        <HorizontalList
          data={data}
          keyExtractor={merchant => merchant.id}
          itemWidth={MERCHANT_CARD_WIDTH}
          renderItem={renderMerchantRow}
        />
      </>
    ),
    [renderMerchantRow],
  );

  const renderSection = useCallback<ListRenderItem<Section>>(
    ({ item }) => {
      if (!feed) {
        return null;
      }

      switch (item.key) {
        case 'categories':
          return (
            <CategoryRail
              categories={typesQuery.data}
              loading={typesQuery.isLoading}
              failed={typesFailed}
              onRetry={refetchTypes}
              selectedSlug={selectedSlug}
              onSelect={openCategory}
            />
          );

        case 'hero':
          return <HeroCarousel promotions={feed.heroPromotions} onPress={openPromotion} />;

        case 'quickPromos':
          return (
            <View style={[styles.gutter, styles.quickPromoRow]}>
              {feed.quickPromotions.map((promotion, index) => (
                <QuickPromoCard
                  key={promotion.id}
                  promotion={promotion}
                  tone={index === 0 ? 'accent' : 'surface'}
                  onPress={openPromotion}
                />
              ))}
            </View>
          );

        case 'features':
          return <FeatureStrip />;

        case 'brands':
          return (
            <>
              <SectionHeader
                eyebrow={t('app.home.curated')}
                title={t('home.headings.brandsYouLove')}
                subtitle={t('app.home.brandsSubtitle')}
                actionLabel={t('home.restaurantRows.seeAll')}
                onActionPress={() => navigation.navigate('Chains')}
              />
              <HorizontalList
                data={feed.brands}
                keyExtractor={chain => chain.id}
                itemWidth={BRAND_CARD_WIDTH}
                renderItem={({ item: chain }) => <BrandCard chain={chain} onPress={openChain} />}
              />
            </>
          );

        case 'essentials':
          return (
            <>
              <SectionHeader title={t('headings.essentials')} />
              <EssentialsGrid onSelect={openEssential} />
            </>
          );

        case 'popular':
          return merchantRow(
            t('home.restaurantRows.popularEyebrow'),
            t('home.restaurantRows.popularTitle'),
            feed.popularRestaurants,
            openRestaurants,
          );

        case 'fastest':
          return merchantRow(
            t('home.restaurantRows.fastestEyebrow'),
            t('home.restaurantRows.fastestTitle'),
            feed.fastestDelivery,
            openRestaurants,
          );

        // Hidden when the call fails or brings fewer than three, as on the web.
        case 'dishes':
          if (!dishesLoading && !dishes.first.length) {
            return null;
          }
          return (
            <>
              <SectionHeader title={t('headings.dishCategories')} />
              <DishCategories dishes={dishes.first} loading={dishesLoading} onSelect={openDish} />
            </>
          );

        case 'moreDishes':
          if (!dishes.more.length) {
            return null;
          }
          return (
            <>
              <SectionHeader title={t('app.home.moreCategories')} />
              <DishCategories dishes={dishes.more} onSelect={openDish} />
            </>
          );

        case 'dinner':
          return merchantRow(
            t('home.restaurantRows.dinnerEyebrow'),
            t('home.restaurantRows.dinnerTitle'),
            feed.dinner,
            openRestaurants,
          );

        case 'offers':
          return merchantRow(
            t('home.restaurantRows.offersEyebrow'),
            t('home.restaurantRows.offersTitle'),
            feed.offers,
            openRestaurants,
          );

        case 'markets':
          return merchantRow(undefined, t('headings.marketCarousel'), feed.markets, openMarkets);

        case 'finalCta':
          return <FinalCta onPress={openMarkets} />;
      }
    },
    [
      feed,
      typesQuery.data,
      typesQuery.isLoading,
      typesFailed,
      refetchTypes,
      selectedSlug,
      openCategory,
      openEssential,
      openPromotion,
      openChain,
      openRestaurants,
      openMarkets,
      openDish,
      dishes,
      dishesLoading,
      merchantRow,
      navigation,
    ],
  );

  if (isError && !refreshing) {
    // Offline with no saved feed (a first launch): the banner says why.
    const offline = isUnreachable((error ?? { status: -1 }) as ApiError);
    return (
      <Screen gutter>
        <View style={styles.centered}>
          <AppText variant="h2" align="center">
            {offline ? t('app.network.notSavedTitle') : t('app.home.feedFailed')}
          </AppText>
          <AppText variant="body" color="textMuted" align="center">
            {offline ? t('app.network.notSavedBody') : t(loadErrorHintKey(error))}
          </AppText>
          <Button label={t('restaurantPage.tryAgain')} fullWidth={false} onPress={handleRefresh} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList<Section>
        data={showSkeleton ? [] : sections}
        renderItem={renderSection}
        keyExtractor={section => section.key}
        ListHeaderComponent={
          <HomeHeader
            deliverTo={deliverTo}
            onChangeAddress={openAddressPicker}
            onSearchPress={openSearch}
          />
        }
        ListEmptyComponent={showSkeleton ? HomeFeedSkeleton : undefined}
        ItemSeparatorComponent={SectionSeparator}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: clearance + spacing.xxl + (hasOrderCard ? ACTIVE_ORDER_BAR_HEIGHT + spacing.md : 0) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
          />
        }
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={7}
        removeClippedSubviews
      />

      <ActiveOrderBar bottom={clearance + spacing.md} />

      <AddressPickerSheet visible={addressesOpen} onClose={closeAddressPicker} />
    </Screen>
  );
}

const SectionSeparator = () => <View style={styles.separator} />;

/** Mirrors the real layout so the feed doesn't jump when data arrives. */
function HomeFeedSkeleton() {
  return (
    <SkeletonScreen fill={false} style={styles.skeleton}>
      <Skeleton width="62%" height={26} radius={radii.md} />
      <View style={styles.skeletonRail}>
        {[0, 1, 2, 3].map(index => (
          <View key={index} style={styles.skeletonCategory}>
            <Skeleton width={72} height={72} radius={radii.xl} />
            <Skeleton width={52} height={12} />
          </View>
        ))}
      </View>
      <Skeleton height={216} radius={radii.xl} />
      <View style={styles.quickPromoRow}>
        <Skeleton height={148} radius={radii.lg} style={styles.flex} />
        <Skeleton height={148} radius={radii.lg} style={styles.flex} />
      </View>
      <View style={styles.skeletonTitleRow}>
        <Skeleton width="50%" height={22} />
        <Skeleton width={72} height={30} radius={radii.pill} />
      </View>
      <View style={styles.quickPromoRow}>
        <View style={styles.flex}>
          <SkeletonStoreCard />
        </View>
        <View style={styles.flex}>
          <SkeletonStoreCard index={1} />
        </View>
      </View>
    </SkeletonScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xs },
  gutter: { paddingHorizontal: SCREEN_GUTTER },
  quickPromoRow: { flexDirection: 'row', gap: spacing.md },
  separator: { height: spacing.xxl },
  skeleton: { gap: spacing.lg, paddingTop: spacing.lg, paddingHorizontal: SCREEN_GUTTER },
  skeletonRail: { flexDirection: 'row', justifyContent: 'space-between' },
  skeletonCategory: { alignItems: 'center', gap: spacing.sm },
  skeletonTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
});
