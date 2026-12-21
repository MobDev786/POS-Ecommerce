import React, { useCallback } from 'react';
import { FlatList, RefreshControl, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary, Screen } from '../../../components/layout';
import {
  AppText,
  IconButton,
  MENU_ROW_HEIGHT,
  Skeleton,
  SkeletonFill,
  SkeletonMenuRow,
  SkeletonScreen,
} from '../../../components/ui';
import { useAppSelector } from '../../../store/hooks';
import { selectBasketQuantities } from '../../basket/basketSlice';
import { colors, SCREEN_GUTTER, spacing } from '../../../theme';
import type { Product } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { useGetMerchantQuery } from '../api/merchantsApi';
import { MenuItemRow } from '../components/MenuItemRow';
import { t } from '../../../i18n/setup';
import { usePullRefresh } from '../../network/usePullRefresh';
import { useTableGuard } from '../../dineIn/useTableGuard';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * Every "Most ordered" dish at one merchant.
 *
 * The rail on the merchant page is a glance; this is the list. Same rows as
 * the menu itself, so an item looks and behaves identically wherever it is
 * met — a dish that changes shape between two screens reads as two dishes.
 */
export function PopularItemsScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'PopularItems'>>();
  const quantities = useAppSelector(selectBasketQuantities);

  const query = useGetMerchantQuery(params.merchantId);
  // At this restaurant's table but not confirmed there: browse only.
  const tableGuard = useTableGuard(params.merchantId);

  const { refreshing, onRefresh } = usePullRefresh(query.refetch);

  const openProduct = useCallback(
    (product: Product) =>
      navigation.navigate('Product', {
        merchantId: params.merchantId,
        productId: product.id,
      }),
    [navigation, params.merchantId],
  );

  const renderItem = useCallback<ListRenderItem<Product>>(
    ({ item }) => (
      <MenuItemRow
        product={item}
        quantityInBasket={quantities[item.id] ?? 0}
        onPress={openProduct}
        canAdd={!tableGuard.away}
      />
    ),
    [quantities, openProduct, tableGuard.away],
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <QueryBoundary {...query} refetch={onRefresh} refreshing={refreshing} skeleton={<PopularSkeleton onBack={navigation.goBack} />}>
        {detail => (
          <FlatList
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
            data={detail.popular}
            renderItem={renderItem}
            keyExtractor={product => product.id}
            contentContainerStyle={styles.content}
            ItemSeparatorComponent={Separator}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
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
                  {detail.merchant.name}
                </AppText>
                <AppText variant="h1" style={styles.title}>
                  {t('app.stores.mostOrdered')}
                </AppText>
                <AppText variant="body" color="textMuted">
                  {t('app.stores.mostOrderedText')}
                </AppText>
                <AppText variant="captionStrong" color="textMuted" style={styles.count}>
                  {t('app.stores.dishes', { count: detail.popular.length })}
                </AppText>
              </View>
            }
          />
        )}
      </QueryBoundary>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

/** The real heading (only the store's name waits), then dish rows to the bottom. */
function PopularSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.skeleton}>
      <View style={styles.header}>
        <IconButton
          name="arrowLeft"
          accessibilityLabel={t('reservationPage.goBack')}
          variant="outline"
          size={40}
          style={styles.back}
          onPress={onBack}
        />
        <Skeleton width="35%" height={12} />
        <AppText variant="h1" style={styles.title}>
          {t('app.stores.mostOrdered')}
        </AppText>
        <AppText variant="body" color="textMuted">
          {t('app.stores.mostOrderedText')}
        </AppText>
        <Skeleton width={90} height={14} style={styles.count} />
      </View>
      <SkeletonScreen>
        <SkeletonFill itemHeight={MENU_ROW_HEIGHT} renderItem={index => <SkeletonMenuRow index={index} />} />
      </SkeletonScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SCREEN_GUTTER, paddingBottom: spacing.huge },
  header: { paddingTop: spacing.sm, paddingBottom: spacing.md },
  back: { marginBottom: spacing.md },
  title: { marginTop: spacing.xxs, marginBottom: spacing.xs },
  count: { marginTop: spacing.lg },
  separator: { height: spacing.md },
  skeleton: { flex: 1, paddingHorizontal: SCREEN_GUTTER },
});
