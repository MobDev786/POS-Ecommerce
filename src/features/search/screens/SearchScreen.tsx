import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import {
  AppImage,
  AppText,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  MetaRow,
  SearchBar,
  Skeleton,
} from '../../../components/ui';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatDeliveryFee, formatDeliveryWindow, formatPrice } from '../../../utils';
import type { Merchant, Product } from '../../../types';
import { openingText } from '../../merchants/openingText';
import type { RootStackParamList } from '../../../navigation/types';
import { useSearchQuery } from '../../merchants/api/merchantsApi';
import { t } from '../../../i18n/setup';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const SUGGESTIONS = ['Burger', 'Pizza', 'Sushi', 'Coffee', 'Bananas', 'Coca-Cola'] as const;

export function SearchScreen() {
  const navigation = useNavigation<Navigation>();
  const [term, setTerm] = useState('');

  // Typing fires a request per keystroke otherwise; 300ms is long enough to
  // collapse a burst of them and short enough to still feel instant.
  const debouncedTerm = useDebouncedValue(term, 300);
  const trimmed = debouncedTerm.trim();

  const { data, isFetching, isError, refetch } = useSearchQuery(trimmed, { skip: trimmed.length === 0 });

  const openMerchant = useCallback(
    (merchant: Merchant) => navigation.navigate('Merchant', { merchantId: merchant.id }),
    [navigation],
  );

  const openProduct = useCallback(
    (product: Product) =>
      navigation.navigate('Product', {
        merchantId: product.merchantId,
        productId: product.id,
      }),
    [navigation],
  );

  const hasResults = (data?.merchants.length ?? 0) + (data?.products.length ?? 0) > 0;

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <IconButton
          name="arrowLeft"
          accessibilityLabel={t('reservationPage.goBack')}
          variant="outline"
          size={40}
          onPress={navigation.goBack}
        />
        <SearchBar
          placeholder={t('nav.searchPlaceholder')}
          value={term}
          onChangeText={setTerm}
          autoFocus
          style={styles.field}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {trimmed.length === 0 ? (
          <View style={styles.block}>
            <AppText variant="eyebrow" color="textMuted">
              {t('app.search.tryFor')}
            </AppText>
            <View style={styles.suggestions}>
              {SUGGESTIONS.map(suggestion => (
                <Chip key={suggestion} label={suggestion} onPress={() => setTerm(suggestion)} />
              ))}
            </View>
          </View>
        ) : isError && !isFetching ? (
          <EmptyState
            icon="search"
            title={t('app.errors.storesFailed')}
            actionLabel={t('checkout.retry')}
            onAction={refetch}
          />
        ) : isFetching && !data ? (
          <View style={styles.block}>
            <Skeleton height={86} radius={14} />
            <Skeleton height={86} radius={14} />
            <Skeleton height={86} radius={14} />
          </View>
        ) : !hasResults ? (
          <EmptyState
            icon="search"
            title={t('app.search.noResults', { term: trimmed })}
            body={t('app.search.tryDifferent')}
          />
        ) : (
          <>
            {data!.merchants.length > 0 ? (
              <View style={styles.block}>
                <AppText variant="eyebrow" color="textMuted">
                  {t('app.search.stores')}
                </AppText>
                {data!.merchants.map(merchant => (
                  <Pressable
                    key={merchant.id}
                    accessibilityRole="button"
                    accessibilityLabel={merchant.name}
                    onPress={() => openMerchant(merchant)}
                    style={({ pressed }) => [
                      styles.row,
                      !merchant.isOpen && styles.closed,
                      pressed && styles.pressed,
                    ]}>
                    <AppImage source={{ uri: merchant.imageUrl }} style={styles.thumb} />
                    <View style={styles.copy}>
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {merchant.name}
                      </AppText>
                      {!merchant.isOpen ? (
                        <AppText variant="captionStrong" color="danger" numberOfLines={1}>
                          {openingText(merchant)}
                        </AppText>
                      ) : (
                        <MetaRow
                          items={[
                            { icon: 'bike', label: formatDeliveryFee(merchant.deliveryFee) },
                            {
                              icon: 'clock',
                              label: formatDeliveryWindow(
                                merchant.deliveryMinMinutes,
                                merchant.deliveryMaxMinutes,
                              ),
                            },
                            { icon: 'star', label: merchant.rating.toFixed(1) },
                          ]}
                        />
                      )}
                    </View>
                    <Icon name="chevronRight" size={15} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            {data!.products.length > 0 ? (
              <View style={styles.block}>
                <AppText variant="eyebrow" color="textMuted">
                  {t('app.search.items')}
                </AppText>
                {data!.products.map(({ product, merchant }) => (
                  <Pressable
                    key={product.id}
                    accessibilityRole="button"
                    accessibilityLabel={
                      merchant.isOpen
                        ? `${product.name}, ${merchant.name}`
                        : `${product.name}, ${merchant.name}, ${openingText(merchant)}`
                    }
                    onPress={() => openProduct(product)}
                    style={({ pressed }) => [
                      styles.row,
                      !merchant.isOpen && styles.closed,
                      pressed && styles.pressed,
                    ]}>
                    <AppImage source={{ uri: product.imageUrl }} style={styles.thumb} />
                    <View style={styles.copy}>
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {product.name}
                      </AppText>
                      <AppText variant="caption" color="textMuted" numberOfLines={1}>
                        {merchant.name}
                      </AppText>
                      {!merchant.isOpen ? (
                        <AppText variant="captionStrong" color="danger" numberOfLines={1}>
                          {openingText(merchant)}
                        </AppText>
                      ) : null}
                    </View>
                    <AppText variant="price">{formatPrice(product.price)}</AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: SCREEN_GUTTER,
    paddingVertical: spacing.md,
  },
  field: { flex: 1 },
  content: { flexGrow: 1, padding: SCREEN_GUTTER, paddingBottom: spacing.huge, gap: spacing.xl },
  block: { gap: spacing.sm },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    ...surfaces.card,
  },
  thumb: { width: 58, height: 58, borderRadius: radii.md },
  copy: { flex: 1, gap: spacing.xxs },
  pressed: { opacity: 0.9 },
  closed: { opacity: 0.6 },
});
