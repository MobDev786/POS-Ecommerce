import React, { useCallback, useMemo } from 'react';
import { FlatList, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { HorizontalList, Screen, ScreenHeader } from '../../../components/layout';
import { EmptyState, SectionHeader } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import type { RootStackParamList } from '../../../navigation/types';
import { SCREEN_GUTTER, spacing } from '../../../theme';
import type { Chain, Merchant } from '../../../types';
import { BRAND_CARD_WIDTH, BrandCard } from '../../home/components/BrandCard';
import { MerchantCard } from '../../home/components/MerchantCard';
import { useFavourites } from '../useFavourites';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * Everything the customer hearted: brands as a row of logos, stores as cards.
 * Tapping a store's heart here takes it off the list.
 */
export function FavouritesScreen() {
  const navigation = useNavigation<Navigation>();
  const { favourites, toggle } = useFavourites();

  const stores = useMemo(
    () => favourites.flatMap(entry => (entry.type === 'store' ? [entry.merchant] : [])),
    [favourites],
  );
  const brands = useMemo(
    () => favourites.flatMap(entry => (entry.type === 'chain' ? [entry.chain] : [])),
    [favourites],
  );

  const openStore = useCallback(
    (merchant: Merchant) => navigation.navigate('Merchant', { merchantId: merchant.id }),
    [navigation],
  );
  const openBrand = useCallback((chain: Chain) => navigation.navigate('Chain', { chainId: chain.id }), [navigation]);
  const forgetStore = useCallback((merchant: Merchant) => toggle({ type: 'store', merchant }), [toggle]);
  const explore = useCallback(() => navigation.navigate('Main', { screen: 'HomeTab' }), [navigation]);

  const renderStore = useCallback<ListRenderItem<Merchant>>(
    ({ item }) => (
      <View style={styles.gutter}>
        <MerchantCard merchant={item} layout="wide" onPress={openStore} isFavourite onToggleFavourite={forgetStore} />
      </View>
    ),
    [openStore, forgetStore],
  );

  return (
    <Screen edges={['top', 'bottom']} background="background">
      <ScreenHeader title={t('app.account.favourites')} />
      {favourites.length === 0 ? (
        <EmptyState
          icon="heart"
          title={t('app.favourites.emptyTitle')}
          body={t('app.favourites.emptyBody')}
          actionLabel={t('app.home.startExploring')}
          onAction={explore}
        />
      ) : (
        <FlatList
          data={stores}
          renderItem={renderStore}
          keyExtractor={merchant => merchant.id}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View>
              {brands.length ? (
                <View style={styles.brands}>
                  <SectionHeader title={t('brand.brands')} />
                  <HorizontalList
                    data={brands}
                    keyExtractor={chain => chain.id}
                    itemWidth={BRAND_CARD_WIDTH}
                    renderItem={({ item }) => <BrandCard chain={item} onPress={openBrand} />}
                  />
                </View>
              ) : null}
              {stores.length ? <SectionHeader title={t('app.search.stores')} /> : null}
            </View>
          }
        />
      )}
    </Screen>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.md, paddingBottom: spacing.huge },
  gutter: { paddingHorizontal: SCREEN_GUTTER },
  brands: { marginBottom: spacing.lg },
  separator: { height: spacing.lg },
});
