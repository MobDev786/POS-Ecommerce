import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ListRenderItem,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewProps,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { HorizontalList, QueryBoundary, Screen } from '../../../components/layout';
import {
  AppText,
  EmptyState,
  Icon,
  MENU_ROW_HEIGHT,
  SearchBar,
  SectionHeader,
  SegmentedControl,
  showDialog,
  Skeleton,
  SkeletonChips,
  SkeletonFill,
  SkeletonMenuRow,
  SkeletonScreen,
} from '../../../components/ui';
import { BasketBar } from '../../basket/components/BasketBar';
import { closedStoreNotice } from '../openingText';
import { DeliveryTimeSheet } from '../../basket/components/DeliveryTimeSheet';
import {
  deliverySlotChosen,
  lineAdded,
  lineQuantityChanged,
  selectBasketQuantities,
  selectDeliverySlot,
} from '../../basket/basketSlice';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatDeliveryWindow, formatPrice } from '../../../utils';
import type { MerchantDetail, Product, SectionId } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { useGetMerchantQuery } from '../api/merchantsApi';
import { TableExperience } from '../../dineIn/components/TableExperience';
import { selectActiveTable } from '../../dineIn/dineInSlice';
import { isTableMenu } from '../../dineIn/tableCheckout';
import { useBasketSwitchGuard } from '../../dineIn/useBasketSwitchGuard';
import { useTableGuard } from '../../dineIn/useTableGuard';
import { MerchantHero } from '../components/MerchantHero';
import { MenuItemRow } from '../components/MenuItemRow';
import { GroceryTile } from '../components/GroceryTile';
import { OfferCard, OFFER_CARD_WIDTH } from '../components/OfferCard';
import { PopularCard, POPULAR_CARD_WIDTH } from '../components/PopularCard';
import { buildMenuRows, sectionAtOffset, type MenuRow } from '../menuRows';
import { quickAddAction } from '../quickAdd';
import { t } from '../../../i18n/setup';
import { VoiceOrderFab } from '../../voiceOrder/components/VoiceOrderFab';
import { voiceOrderContext } from '../../voiceOrder/voiceFab';
import { usePullRefresh } from '../../network/usePullRefresh';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** Where each menu row sits in the list, by row index; filled as rows lay out. */
const RowTopsContext = createContext<Map<number, number> | null>(null);

/**
 * The menu list's cells are direct children of its content, so a cell's
 * layout y is its position in the list — which is what the tabs follow.
 */
function MenuCell({ index, onLayout, ...props }: ViewProps & { index: number }) {
  const rowTops = useContext(RowTopsContext);
  return (
    <View
      {...props}
      onLayout={(event: LayoutChangeEvent) => {
        rowTops?.set(index, event.nativeEvent.layout.y);
        onLayout?.(event);
      }}
    />
  );
}
type Fulfilment = 'delivery' | 'pickup';

/**
 * One screen for both merchant kinds.
 *
 * Restaurants and markets share the hero, offers and section tabs; only the
 * product list differs — a single column of menu rows versus a two-column
 * grocery grid. Splitting them into two screens would duplicate everything
 * above the list.
 */
/** A closed store's items can be looked at but not added: says so, and returns true. */
function refuseClosedStore(detail: MerchantDetail): boolean {
  const closed = closedStoreNotice(detail.merchant);
  if (closed) {
    showDialog(closed.title, closed.opens ?? undefined);
  }
  return closed !== null;
}

export function MerchantScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Merchant'>>();
  const dispatch = useAppDispatch();
  const quantities = useAppSelector(selectBasketQuantities);
  const activeTable = useAppSelector(state => selectActiveTable(state));

  const [activeSectionId, setActiveSectionId] = useState<SectionId>();
  const [whenOpen, setWhenOpen] = useState(false);

  const scheduledFor = useAppSelector(selectDeliverySlot);
  const [fulfilment, setFulfilment] = useState<Fulfilment>('delivery');

  const query = useGetMerchantQuery(params.merchantId);

  const { refreshing, onRefresh } = usePullRefresh(query.refetch);
  const guardBasketSwitch = useBasketSwitchGuard();
  // At this restaurant's table but not confirmed there: no basket yet.
  const tableGuard = useTableGuard(params.merchantId);

  // The whole menu is one list; the tabs jump within it and follow it.
  const isMarketMenu = query.data?.merchant.kind === 'market';
  const menu = useMemo(
    () => buildMenuRows(query.data?.sections ?? [], isMarketMenu ? 2 : 1),
    [query.data?.sections, isMarketMenu],
  );
  const listRef = useRef<FlatList<MenuRow>>(null);
  const tabsHeight = useRef(0);
  // While a tab tap is scrolling, the sections passing by don't take over.
  const followPausedUntil = useRef(0);

  const scrollToSection = useCallback(
    (id: SectionId) => {
      setActiveSectionId(id);
      const index = menu.titleIndex[id];
      if (index === undefined) {
        return;
      }
      followPausedUntil.current = Date.now() + 800;
      listRef.current?.scrollToIndex({
        index,
        viewOffset: tabsHeight.current,
        animated: true,
      });
    },
    [menu.titleIndex],
  );

  // Rows far below aren't measured yet: get near by estimate, then land exactly.
  const onScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      listRef.current?.scrollToOffset({
        offset: info.averageItemLength * info.index,
        animated: false,
      });
      setTimeout(
        () =>
          listRef.current?.scrollToIndex({
            index: info.index,
            viewOffset: tabsHeight.current,
            animated: true,
          }),
        100,
      );
    },
    [],
  );

  // Where each title row sits in the list, recorded as rows are laid out.
  const titleTops = useRef(new Map<number, number>());
  const titleIndexRef = useRef(menu.titleIndex);
  titleIndexRef.current = menu.titleIndex;

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (Date.now() < followPausedUntil.current) {
      return;
    }
    const line = event.nativeEvent.contentOffset.y + tabsHeight.current + 1;
    setActiveSectionId(sectionAtOffset(titleIndexRef.current, titleTops.current, line));
  }, []);

  const openProduct = useCallback(
    (product: Product) =>
      navigation.navigate('Product', {
        merchantId: params.merchantId,
        productId: product.id,
      }),
    [navigation, params.merchantId],
  );

  const allowTable = tableGuard.allow;
  const openBasket = useCallback(() => {
    if (allowTable()) {
      navigation.navigate('Basket');
    }
  }, [navigation, allowTable]);

  const openPopular = useCallback(
    () => navigation.navigate('PopularItems', { merchantId: params.merchantId }),
    [navigation, params.merchantId],
  );

  /** Groceries have no options, so they go straight into the basket. */
  const addGrocery = useCallback(
    (detail: MerchantDetail, product: Product) => {
      if (refuseClosedStore(detail)) {
        return;
      }
      guardBasketSwitch(detail.merchant.id, () =>
        dispatch(
          lineAdded({
            merchantId: detail.merchant.id,
            merchantName: detail.merchant.name,
            merchantImageUrl: detail.merchant.imageUrl,
            siteHash: detail.siteHash,
            line: {
              productId: product.id,
              name: product.name,
              imageUrl: product.imageUrl,
              unitPrice: product.price,
              quantity: 1,
              stock: product.stock,
              categoryId: product.categoryId,
            },
          }),
        ),
      );
    },
    [dispatch, guardBasketSwitch],
  );

  const setGroceryQuantity = useCallback(
    (detail: MerchantDetail, product: Product, quantity: number) => {
      // Fewer is always fine; more of a closed store's item is not.
      const more = quantity > (quantities[product.id] ?? 0);
      if (more && (refuseClosedStore(detail) || !allowTable())) {
        return;
      }
      dispatch(lineQuantityChanged({ productId: product.id, quantity }));
    },
    [dispatch, quantities, allowTable],
  );

  return (
    <Screen edges={['top']}>
      <QueryBoundary {...query} refetch={onRefresh} refreshing={refreshing} skeleton={<MerchantSkeleton onBack={navigation.goBack} />} errorTitle={t('app.stores.storeFailed')}>
        {detail => {
          const isMarket = detail.merchant.kind === 'market';
          // Ordering at a table: no delivery, pickup, scheduling or booking.
          const atTable = isTableMenu(activeTable, detail.merchant.id, Boolean(params.tableArrival));
          const sections = detail.sections;
          const visibleSections = sections.filter(section => section.products.length > 0);
          const activeId =
            visibleSections.find(section => section.id === activeSectionId)?.id ??
            visibleSections[0]?.id;

          const renderMenuItem = (item: Product) => (
            <View style={styles.rowGutter}>
              <MenuItemRow
                product={item}
                quantityInBasket={quantities[item.id] ?? 0}
                onPress={openProduct}
                canAdd={!tableGuard.away}
              />
            </View>
          );

          const renderGrocery = (item: Product) => (
            <GroceryTile
              product={item}
              quantityInBasket={quantities[item.id] ?? 0}
              onPress={openProduct}
              onAdd={product => addGrocery(detail, product)}
              onChangeQuantity={(product, quantity) => setGroceryQuantity(detail, product, quantity)}
              canAdd={!tableGuard.away}
            />
          );

          const renderRow: ListRenderItem<MenuRow> = ({ item: row }) => {
            switch (row.kind) {
              case 'header':
                return (
                  <View>
                    <MerchantHero
                      detail={detail}
                      onSearch={isMarket ? () => navigation.navigate('Search') : undefined}
                      hideMinOrder={atTable}
                    />

                    {atTable ? null : (
                      <View style={styles.header}>
                        {isMarket ? (
                          <>
                            <View style={styles.statStrip}>
                              <Stat
                                label={t('restaurantPage.delivery')}
                                value={formatDeliveryWindow(
                                  detail.merchant.deliveryMinMinutes,
                                  detail.merchant.deliveryMaxMinutes,
                                )}
                              />
                              <Stat label={t('restaurantPage.minOrder')} value={formatPrice(detail.merchant.minOrder)} />
                              <Stat label={t('app.stores.rating')} value={`★ ${detail.merchant.rating.toFixed(1)}`} />
                            </View>

                            <SearchBar
                              placeholder={t('restaurantPage.searchRestaurant', { name: detail.merchant.name })}
                              onPress={() => navigation.navigate('Search')}
                            />
                          </>
                        ) : (
                          <>
                            <FulfilmentToggle
                              detail={detail}
                              value={fulfilment}
                              onChange={setFulfilment}
                            />

                            <View style={styles.whenRow}>
                              <Pill
                                icon="clock"
                                label={t('headings.schedule.when')}
                                value={scheduledFor?.label ?? t('app.checkout.standard')}
                                trailing="chevronDown"
                                onPress={() => setWhenOpen(true)}
                              />
                              {detail.acceptsReservations ? (
                                <Pill
                                  icon="calendar"
                                  label=""
                                  value={t('restaurantPage.bookTable')}
                                  trailing="chevronRight"
                                  onPress={() =>
                                    navigation.navigate('Reservation', {
                                      merchantId: detail.merchant.id,
                                    })
                                  }
                                />
                              ) : null}
                            </View>
                          </>
                        )}
                      </View>
                    )}

                    {detail.offers.length > 0 ? (
                      <View style={styles.offers}>
                        <AppText variant="h2" style={styles.offersTitle}>
                          Deals &amp; benefits
                        </AppText>
                        <HorizontalList
                          data={detail.offers}
                          keyExtractor={offer => offer.id}
                          itemWidth={OFFER_CARD_WIDTH}
                          renderItem={({ item }) => <OfferCard offer={item} />}
                        />
                      </View>
                    ) : null}

                    {detail.popular.length > 0 ? (
                      <View style={styles.popular}>
                        <SectionHeader
                          title={t('app.stores.mostOrdered')}
                          actionLabel={t('market.seeAll')}
                          onActionPress={openPopular}
                        />
                        <HorizontalList
                          data={detail.popular}
                          keyExtractor={product => product.id}
                          itemWidth={POPULAR_CARD_WIDTH}
                          renderItem={({ item }) => (
                            <PopularCard
                              product={item}
                              quantityInBasket={quantities[item.id] ?? 0}
                              onPress={openProduct}
                              onAdd={product =>
                                quickAddAction(detail.merchant.kind) === 'open-product'
                                  ? openProduct(product)
                                  : addGrocery(detail, product)
                              }
                              canAdd={!tableGuard.away}
                            />
                          )}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              case 'tabs':
                return (
                  <View
                    style={styles.tabs}
                    onLayout={event => {
                      tabsHeight.current = event.nativeEvent.layout.height;
                    }}>
                    <SegmentedControl
                      options={visibleSections.map(section => section.id)}
                      value={activeId ?? ('' as SectionId)}
                      onChange={scrollToSection}
                      getLabel={(id: string) =>
                        sections.find(section => section.id === id)?.name ?? id
                      }
                      accessibilityLabel={t('app.stores.menuSections')}
                    />
                  </View>
                );
              case 'empty':
                // Nothing to order yet: say so, rather than leave a blank page.
                return (
                  <EmptyState
                    icon={isMarket ? 'bag' : 'store'}
                    title={isMarket ? t('headings.market.noProducts') : t('headings.restaurant.noItems')}
                    body={isMarket ? t('market.noProductsMessage') : t('restaurantPage.thisStoreEmpty')}
                    actionLabel={navigation.canGoBack() ? t('reservationPage.goBack') : undefined}
                    onAction={navigation.canGoBack() ? navigation.goBack : undefined}
                    style={styles.emptyMenu}
                  />
                );
              case 'title':
                return (
                  <AppText variant="h2" style={styles.sectionTitle}>
                    {row.name}
                  </AppText>
                );
              case 'items':
                return isMarket ? (
                  <View style={styles.gridRow}>
                    {row.products.map(product => (
                      <React.Fragment key={product.id}>{renderGrocery(product)}</React.Fragment>
                    ))}
                    {row.products.length < 2 ? <View style={styles.gridFiller} /> : null}
                  </View>
                ) : (
                  <View style={styles.menuRow}>{renderMenuItem(row.products[0])}</View>
                );
            }
          };

          return (
            <>
              <TableExperience detail={detail} arrival={params.tableArrival} />

              <RowTopsContext.Provider value={titleTops.current}>
                <FlatList
                  refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
                  ref={listRef}
                  data={menu.rows}
                  renderItem={renderRow}
                  keyExtractor={row => row.key}
                  stickyHeaderIndices={menu.tabsIndex >= 0 ? [menu.tabsIndex] : undefined}
                  contentContainerStyle={styles.content}
                  showsVerticalScrollIndicator={false}
                  initialNumToRender={8}
                  windowSize={11}
                  onScrollToIndexFailed={onScrollToIndexFailed}
                  onScrollBeginDrag={() => {
                    followPausedUntil.current = 0;
                  }}
                  CellRendererComponent={MenuCell}
                  onScroll={onScroll}
                  scrollEventThrottle={32}
                />
              </RowTopsContext.Provider>

              <BasketBar onPress={openBasket} />

              {isMarket ? null : (
                <VoiceOrderFab
                  onPress={() =>
                    navigation.navigate('VoiceOrder', {
                      context: voiceOrderContext({
                        merchantId: detail.merchant.id,
                        restaurantName: detail.merchant.name,
                        table: activeTable,
                        tableLabel: activeTable ? t('callWaiter.table', { table: activeTable.tableId }) : '',
                      }),
                    })
                  }
                />
              )}

              <DeliveryTimeSheet
                visible={whenOpen}
                standardLabel={formatDeliveryWindow(
                  detail.merchant.deliveryMinMinutes,
                  detail.merchant.deliveryMaxMinutes,
                )}
                value={scheduledFor}
                onChange={slot => dispatch(deliverySlotChosen(slot))}
                onClose={() => setWhenOpen(false)}
              />
            </>
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText variant="captionStrong">{value}</AppText>
    </View>
  );
}

function FulfilmentToggle({
  detail,
  value,
  onChange,
}: {
  detail: MerchantDetail;
  value: Fulfilment;
  onChange: (next: Fulfilment) => void;
}) {
  return (
    <View style={styles.toggle}>
      <ToggleOption
        selected={value === 'delivery'}
        icon="bike"
        title={t('restaurantPage.delivery')}
        subtitle={`${formatDeliveryWindow(
          detail.merchant.deliveryMinMinutes,
          detail.merchant.deliveryMaxMinutes,
        )} · ${formatPrice(detail.merchant.deliveryFee)}`}
        onPress={() => onChange('delivery')}
      />
      {detail.supportsPickup ? (
        <ToggleOption
          selected={value === 'pickup'}
          icon="pin"
          title={t('restaurantPage.pickup')}
          subtitle={formatDeliveryWindow(detail.pickupMinMinutes, detail.pickupMaxMinutes)}
          onPress={() => onChange('pickup')}
        />
      ) : null}
    </View>
  );
}

function ToggleOption({
  selected,
  icon,
  title,
  subtitle,
  onPress,
}: {
  selected: boolean;
  icon: 'bike' | 'pin';
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.toggleOption, selected && styles.toggleOptionSelected]}>
      <Icon name={icon} size={18} color={selected ? colors.textInverse : colors.text} />
      <View style={styles.toggleCopy}>
        <AppText variant="captionStrong" color={selected ? 'textInverse' : 'text'}>
          {title}
        </AppText>
        <AppText variant="caption" color={selected ? 'textInverse' : 'textMuted'}>
          {subtitle}
        </AppText>
      </View>
    </Pressable>
  );
}

function Pill({
  icon,
  label,
  value,
  trailing,
  onPress,
}: {
  icon: 'clock' | 'calendar';
  label: string;
  value: string;
  trailing: 'chevronDown' | 'chevronRight';
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      style={styles.pill}>
      <Icon name={icon} size={17} color={colors.accentPressed} />
      <View style={styles.pillCopy}>
        {label ? (
          <AppText variant="label" color="textMuted">
            {label}
          </AppText>
        ) : null}
        <AppText variant="captionStrong">{value}</AppText>
      </View>
      <Icon name={trailing} size={13} color={colors.textMuted} />
    </Pressable>
  );
}

/** The store's photo, name and ordering options, then menu rows to the bottom. */
function MerchantSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <SkeletonScreen exit={{ onPress: onBack }}>
      <Skeleton height={220} radius={0} />
      <View style={styles.skeletonBody}>
        <View style={styles.skeletonCentred}>
          <Skeleton width="62%" height={28} radius={radii.md} />
          <Skeleton width="78%" height={14} />
        </View>
        <View style={styles.skeletonPair}>
          <Skeleton height={72} radius={radii.lg} style={styles.skeletonHalf} />
          <Skeleton height={72} radius={radii.lg} style={styles.skeletonHalf} />
        </View>
        <SkeletonChips />
        <Skeleton width="40%" height={20} />
        <SkeletonFill itemHeight={MENU_ROW_HEIGHT} renderItem={index => <SkeletonMenuRow index={index} />} />
      </View>
    </SkeletonScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 120 },
  rowGutter: { paddingHorizontal: SCREEN_GUTTER },
  gridRow: {
    flexDirection: 'row',
    paddingHorizontal: SCREEN_GUTTER,
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  menuRow: { marginBottom: spacing.md },
  emptyMenu: { paddingTop: spacing.xl },
  gridFiller: { flex: 1 },

  header: { paddingHorizontal: SCREEN_GUTTER, paddingBottom: spacing.lg, gap: spacing.md },
  statStrip: {
    flexDirection: 'row',
    paddingVertical: spacing.md,
    ...surfaces.card,
  },
  stat: { flex: 1, alignItems: 'center', gap: spacing.xxs },

  toggle: { flexDirection: 'row', gap: spacing.md },
  toggleOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    ...surfaces.card,
  },
  toggleOptionSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleCopy: { flex: 1, gap: spacing.xxs },

  whenRow: { flexDirection: 'row', gap: spacing.md },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    ...surfaces.card,
  },
  pillCopy: { flex: 1 },

  offers: { paddingBottom: spacing.lg, gap: spacing.md },
  offersTitle: { paddingHorizontal: SCREEN_GUTTER },

  popular: { paddingBottom: spacing.lg },
  // Pinned over the list, so it needs the screen's own background.
  tabs: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
  },
  sectionTitle: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },

  skeletonBody: { padding: SCREEN_GUTTER, gap: spacing.lg },
  skeletonCentred: { alignItems: 'center', gap: spacing.sm },
  skeletonPair: { flexDirection: 'row', gap: spacing.md },
  skeletonHalf: { flex: 1 },
});
