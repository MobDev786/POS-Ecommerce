import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import {
  AppText,
  Chip,
  EmptyState,
  IconButton,
  SearchBar,
  logoRowHeight,
  SkeletonFill,
  SkeletonLogoRow,
  SkeletonScreen,
} from '../../../components/ui';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { SCREEN_GUTTER, spacing } from '../../../theme';
import type { Merchant, Product } from '../../../types';
import { SearchStoreCard } from '../components/SearchStoreCard';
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

  const hasResults = (data?.stores.length ?? 0) > 0;

  return (
    <Screen edges={['top', 'bottom']}>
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
          <SkeletonScreen>
            <SkeletonFill
              itemHeight={logoRowHeight(62)}
              gap={spacing.lg}
              renderItem={index => <SkeletonLogoRow index={index} logo={62} lines={2} />}
            />
          </SkeletonScreen>
        ) : !hasResults ? (
          <EmptyState
            icon="search"
            title={t('app.search.noResults', { term: trimmed })}
            body={t('app.search.tryDifferent')}
          />
        ) : (
          <View style={styles.results}>
            {data!.stores.map(hit => (
              <SearchStoreCard
                key={hit.merchant.id}
                hit={hit}
                term={trimmed}
                onOpenStore={openMerchant}
                onOpenProduct={openProduct}
              />
            ))}
          </View>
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
  results: { gap: spacing.md },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
