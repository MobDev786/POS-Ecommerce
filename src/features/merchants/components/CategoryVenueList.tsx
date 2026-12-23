import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary } from '../../../components/layout';
import { AppText, Chip, EmptyState, IconButton, SearchBar, Skeleton } from '../../../components/ui';
import { colors, SCREEN_GUTTER, radii, spacing } from '../../../theme';
import type { CategoryId, Merchant, Product } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { t } from '../../../i18n/setup';
import { SearchStoreCard } from '../../search/components/SearchStoreCard';
import { useGetCatalogSearchQuery, useGetCatalogTagQuery, useGetCategoryVenuesQuery } from '../api/merchantsApi';
import { catalogGate, catalogTerm, venuePlan, type CatalogAnswer, type CatalogOutlets } from '../catalogFilter';
import { categoryBusinessTypes } from '../../../services/remote/mappers/stores';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import {
  isUnavailable,
  subCategoriesOf,
  venueStats,
  visibleVenues,
  type VenueRow,
} from '../subCategories';
import { useRefetchVenueItems, useVenueRows } from '../useVenueRows';
import { SubCategoryRow } from './SubCategoryRow';
import { usePullRefresh } from '../../network/usePullRefresh';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** How long typing settles before the catalog is asked, as on the web. */
const SEARCH_DEBOUNCE_MS = 300;

/** Where one catalog query stands; only an answer for the current question counts. */
const answerOf = (query: { currentData?: CatalogOutlets; isError: boolean }): CatalogAnswer =>
  query.currentData ? { status: 'answered', catalog: query.currentData } : query.isError ? { status: 'failed' } : { status: 'loading' };

/** About the height of a venue card, so loading rows hold their place. */
const ROW_SKELETON_HEIGHT = 300;

export type CategoryVenueListProps = {
  categoryId: CategoryId;
  eyebrow: string;
  title: string;
  /** A tag to start narrowed to: the dish category tapped on Home. */
  initialTag?: string;
};

/**
 * A category page, as the web shows it: "Browse by category" chips made from
 * the tags of the items loaded, then each venue with its first items. Rows
 * and chips fill in as each venue answers; one venue failing shows it empty.
 *
 * A search or a tag first asks the server's product catalog (SearchProducts,
 * GetOutletsByTag) which venues have matches, and only those load their items;
 * the rest are hidden unasked. When it can't say, every venue loads, as before.
 */
export function CategoryVenueList({ categoryId, eyebrow, title, initialTag }: CategoryVenueListProps) {
  const navigation = useNavigation<Navigation>();
  const query = useGetCategoryVenuesQuery(categoryId);

  const [picked, setPicked] = useState<string | null>(initialTag?.trim() || null);
  const [search, setSearch] = useState('');
  const [sortAZ, setSortAZ] = useState(false);

  // The catalog is asked for the listing's own business types (food: 4 and 20).
  const types = categoryBusinessTypes(Number(categoryId)).join(',');
  const term = catalogTerm(useDebouncedValue(search, SEARCH_DEBOUNCE_MS));
  const searched = useGetCatalogSearchQuery({ search: term, types }, { skip: term === '' });
  const tagged = useGetCatalogTagQuery({ tag: picked ?? '', types }, { skip: picked === null });
  // Still typing: nothing new loads until the term settles and the catalog answers.
  const settled = catalogTerm(search) === term;
  const gate = settled
    ? catalogGate({
        term,
        search: term ? answerOf(searched) : null,
        tag: picked,
        tagged: picked ? answerOf(tagged) : null,
      })
    : 'wait';
  const plan = query.data ? venuePlan(query.data, gate) : undefined;

  // A tag's items can be anywhere in a menu: with one picked, each venue loads its whole menu.
  const full = picked !== null;
  const rows = useVenueRows(query.data, plan, full);
  const refetchItems = useRefetchVenueItems(query.data, plan, full);
  const { refreshing, onRefresh } = usePullRefresh(query.refetch, refetchItems);

  const chips = useMemo(() => subCategoriesOf(rows), [rows]);
  const visible = useMemo(() => visibleVenues(rows, { picked, query: search, sortAZ }), [rows, picked, search, sortAZ]);
  const stats = venueStats(visible);
  const narrowed = picked !== null || search.trim() !== '';
  const clearFilters = useCallback(() => {
    setPicked(null);
    setSearch('');
  }, []);

  const openVenue = useCallback(
    (merchant: Merchant) => navigation.navigate('Merchant', { merchantId: merchant.id }),
    [navigation],
  );
  const openProduct = useCallback(
    (product: Product) => navigation.navigate('Product', { merchantId: product.merchantId, productId: product.id }),
    [navigation],
  );

  const renderRow = useCallback<ListRenderItem<VenueRow>>(
    ({ item }) => (
      <View style={styles.gutter}>
        {item.items === undefined ? (
          <Skeleton height={ROW_SKELETON_HEIGHT} radius={radii.xl} />
        ) : (
          <SearchStoreCard
            hit={{ merchant: item.venue.merchant, products: item.items }}
            term={search}
            showTags
            isItemUnavailable={product => isUnavailable(product, item.venue.merchant)}
            onOpenStore={openVenue}
            onOpenProduct={openProduct}
          />
        )}
      </View>
    ),
    [search, openVenue, openProduct],
  );

  const header = (
    <View style={styles.header}>
      <IconButton
        name="arrowLeft"
        accessibilityLabel={t('reservationPage.goBack')}
        variant="outline"
        size={40}
        style={styles.back}
        onPress={navigation.goBack}
      />
      <AppText variant="eyebrow" color="textAccent">
        {eyebrow}
      </AppText>
      <AppText variant="h1" style={styles.title}>
        {title}
      </AppText>
      {stats.places > 0 ? (
        <AppText variant="body" color="textMuted">
          {`${stats.places} ${t(stats.places === 1 ? 'restaurantsListing.place' : 'restaurantsListing.places')} · ${
            stats.items
          } ${t('restaurantsListing.items')}`}
        </AppText>
      ) : null}

      <SearchBar
        placeholder={t('restaurantsListing.search')}
        value={search}
        onChangeText={setSearch}
        style={styles.search}
      />

      <View style={styles.tools}>
        <Chip label={t('restaurantsListing.sortAZ')} selected={sortAZ} onPress={() => setSortAZ(on => !on)} />
        {narrowed ? <Chip label={t('restaurantsListing.clearFilters')} onPress={clearFilters} /> : null}
      </View>

      {query.isError ? null : <SubCategoryRow items={chips} picked={picked} onPick={setPicked} />}

      <AppText variant="h3" style={styles.allPlaces}>
        {t('restaurantsListing.allPlaces')}
      </AppText>
    </View>
  );

  return (
    <QueryBoundary {...query} refetch={onRefresh} refreshing={refreshing} skeleton={<View>{header}<RowsSkeleton /></View>}>
      {() => (
        <FlatList
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
          data={visible}
          renderItem={renderRow}
          keyExtractor={row => row.venue.merchant.id}
          contentContainerStyle={styles.content}
          ItemSeparatorComponent={Separator}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={
            narrowed ? (
              <EmptyState
                icon="search"
                body={t('restaurantsListing.noMatches')}
                actionLabel={t('restaurantsListing.clearFilters')}
                onAction={clearFilters}
              />
            ) : (
              <EmptyState icon="store" title={t('restaurantsListing.noPlacesTitle')} body={t('restaurantsListing.noPlaces')} />
            )
          }
        />
      )}
    </QueryBoundary>
  );
}

const Separator = () => <View style={styles.separator} />;

function RowsSkeleton() {
  return (
    <View style={[styles.gutter, styles.skeletonRows]}>
      <Skeleton height={ROW_SKELETON_HEIGHT} radius={radii.xl} />
      <Skeleton height={ROW_SKELETON_HEIGHT} radius={radii.xl} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: spacing.huge },
  header: { paddingHorizontal: SCREEN_GUTTER, paddingTop: spacing.sm, paddingBottom: spacing.md },
  back: { marginBottom: spacing.sm },
  title: { marginTop: spacing.xxs, marginBottom: spacing.xs },
  search: { marginTop: spacing.lg },
  tools: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  allPlaces: { marginTop: spacing.xl },
  gutter: { paddingHorizontal: SCREEN_GUTTER },
  separator: { height: spacing.lg },
  skeletonRows: { gap: spacing.lg },
});
