import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary, Screen } from '../../../components/layout';
import {
  AppImage,
  AppText,
  Dot,
  EmptyState,
  IconButton,
  SegmentedControl,
  logoRowHeight,
  Skeleton,
  SkeletonChips,
  SkeletonFill,
  SkeletonLogoRow,
  SkeletonScreen,
} from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import type { ChainLocation } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { useGetChainQuery } from '../api/merchantsApi';
import { LocationRow } from '../components/LocationRow';
import { t } from '../../../i18n/setup';
import { FavouriteButton } from '../../favourites/components/FavouriteButton';
import { usePullRefresh } from '../../network/usePullRefresh';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** Filters the design offers above the locations list. */
const FILTERS = ['All', 'Open now', 'Fast delivery'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_KEYS: Record<Filter, string> = {
  All: 'brand.filter.all',
  'Open now': 'brand.filter.openNow',
  'Fast delivery': 'brand.filter.fast',
};
const filterLabel = (filter: Filter) => t(FILTER_KEYS[filter]);

export function ChainScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Chain'>>();
  const [filter, setFilter] = useState<Filter>('All');

  const query = useGetChainQuery(params.chainId);

  const { refreshing, onRefresh } = usePullRefresh(query.refetch);

  const openLocation = useCallback(
    (location: ChainLocation) =>
      navigation.navigate('Merchant', { merchantId: location.merchant.id }),
    [navigation],
  );

  // The hero is full-bleed, so the gutter lives on the rows rather than on the
  // list's content container.
  const renderLocation = useCallback<ListRenderItem<ChainLocation>>(
    ({ item }) => (
      <View style={styles.rowGutter}>
        <LocationRow location={item} onPress={openLocation} />
      </View>
    ),
    [openLocation],
  );

  return (
    <Screen edges={['top', 'bottom']} background="background">
      <QueryBoundary {...query} refetch={onRefresh} refreshing={refreshing} skeleton={<ChainSkeleton onBack={navigation.goBack} />} errorTitle={t('app.stores.brandFailed')}>
        {detail => {
          // Filtering here rather than in the list keeps the row component
          // pure and the predicate in one readable place.
          const locations = detail.locations.filter(({ merchant }) => {
            switch (filter) {
              case 'Open now':
                return merchant.isOpen;
              case 'Fast delivery':
                return merchant.deliveryMaxMinutes <= 30;
              default:
                return true;
            }
          });

          const openCount = detail.locations.filter(l => l.merchant.isOpen).length;
          const fastest = Math.min(...detail.locations.map(l => l.merchant.deliveryMinMinutes));

          return (
            <FlatList
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
              data={locations}
              renderItem={renderLocation}
              keyExtractor={item => item.merchant.id}
              contentContainerStyle={styles.content}
              ItemSeparatorComponent={Separator}
              showsVerticalScrollIndicator={false}
              ListHeaderComponent={
                <View>
                  <View style={styles.hero}>
                    <AppImage source={{ uri: detail.heroImageUrl }} style={styles.heroImage} />
                    <View style={styles.heroScrim} />

                    <View style={styles.heroBar}>
                      <IconButton
                        name="arrowLeft"
                        accessibilityLabel={t('reservationPage.goBack')}
                        onPress={navigation.goBack}
                      />
                      <FavouriteButton entry={{ type: 'chain', chain: detail.chain }} />
                    </View>

                    <View style={styles.heroCopy}>
                      <View style={styles.localRow}>
                        <Dot />
                        <AppText variant="eyebrow" color="textInverse">
                          {t('app.stores.localFavourite')}
                        </AppText>
                      </View>
                      <AppText variant="display" color="textInverse">
                        {detail.chain.name}
                      </AppText>
                    </View>
                  </View>

                  <View style={styles.body}>
                    <AppText variant="body" color="textMuted">
                      {detail.description}
                    </AppText>

                    <View style={styles.stats}>
                      <Stat value={String(detail.chain.locationCount)} label={t('brand.locations')} />
                      <Divider />
                      <Stat value={String(openCount)} label={t('brand.filter.openNow')} />
                      <Divider />
                      <Stat value={String(fastest)} unit={t('brand.min')} label={t('brand.fastest')} />
                    </View>

                    {/* Bled out so the track runs to the screen edge instead of
                        wrapping onto a second line. */}
                      <SegmentedControl
                        options={FILTERS}
                        value={filter}
                        onChange={setFilter}
                        getLabel={filterLabel}
                      accessibilityLabel={t('app.stores.filterLocations')}
                    />

                    <View style={styles.listHeading}>
                      <AppText variant="eyebrow" color="textAccent">
                        {t('brand.storeLocations')}
                      </AppText>
                      <AppText variant="h2">Find your closest {detail.chain.name}</AppText>
                      <AppText variant="caption" color="textMuted">
                        {t('brand.available', { count: detail.locations.length })}
                      </AppText>
                    </View>
                  </View>
                </View>
              }
              ListEmptyComponent={
                <EmptyState icon="store" body={t('app.stores.noLocationMatch')} />
              }
            />
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

/**
 * One figure in the summary strip.
 *
 * The unit rides beside the number on the same baseline — "15 min" is one
 * quantity, and splitting it into a figure with a word underneath makes it
 * read as two.
 */
function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statValue}>
        <AppText variant="h2">{value}</AppText>
        {unit ? (
          <AppText variant="caption" color="textMuted" style={styles.statUnit}>
            {unit}
          </AppText>
        ) : null}
      </View>
      <AppText variant="caption" color="textMuted" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const Divider = () => <View style={styles.statDivider} />;

/** The brand's photo and facts, its filters, then locations to the bottom. */
function ChainSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <SkeletonScreen exit={{ onPress: onBack }}>
      <Skeleton height={230} radius={0} />
      <View style={styles.skeletonBody}>
        <Skeleton width="80%" height={14} />
        <Skeleton height={86} radius={radii.lg} />
        <SkeletonChips widths={[2, 3.5, 4]} />
        <SkeletonFill
          itemHeight={logoRowHeight(82)}
          renderItem={index => <SkeletonLogoRow index={index} logo={82} lines={2} />}
        />
      </View>
    </SkeletonScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.huge },

  hero: { height: 230, backgroundColor: colors.primaryDark },
  heroImage: { ...StyleSheet.absoluteFill },
  heroScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(6, 40, 63, 0.45)' },
  heroBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: SCREEN_GUTTER,
  },
  heroCopy: {
    position: 'absolute',
    left: SCREEN_GUTTER,
    right: SCREEN_GUTTER,
    bottom: spacing.xl,
    gap: spacing.xs,
  },
  localRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },

  body: { paddingHorizontal: SCREEN_GUTTER, paddingTop: spacing.xl, gap: spacing.lg },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    ...surfaces.card,
  },
  stat: { flex: 1, alignItems: 'center', gap: spacing.xxs },
  statValue: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  statUnit: { marginBottom: 1 },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginVertical: spacing.xs,
    backgroundColor: colors.divider,
  },
  listHeading: { marginTop: spacing.sm, gap: spacing.xs },

  rowGutter: { paddingHorizontal: SCREEN_GUTTER },
  separator: { height: spacing.md },

  skeletonBody: { padding: SCREEN_GUTTER, gap: spacing.lg },
});
