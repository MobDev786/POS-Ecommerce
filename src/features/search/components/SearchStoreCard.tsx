import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppImage, AppText, Icon, MetaRow } from '../../../components/ui';
import { colors, radii, spacing, surfaces, textVariants } from '../../../theme';
import { formatDeliveryFee, formatDeliveryWindow, formatPrice } from '../../../utils';
import type { Merchant, Product } from '../../../types';
import type { SearchStoreHit } from '../../merchants/api/merchantsApi';
import { openingText } from '../../merchants/openingText';
import { t } from '../../../i18n/setup';
import { highlightParts } from '../highlight';

const DISH_WIDTH = 128;
const DISH_IMAGE_HEIGHT = 88;
const LOGO_SIZE = 56;

export type SearchStoreCardProps = {
  hit: SearchStoreHit;
  term: string;
  onOpenStore: (merchant: Merchant) => void;
  onOpenProduct: (product: Product) => void;
};

/**
 * One store in the search results, with the items it sells that match the
 * term beneath it: the shopper sees who offers a dish before picking one.
 * A closed store is shown faded with when it opens; its items still open,
 * and the product screen says why they cannot be added.
 */
function SearchStoreCardBase({ hit, term, onOpenStore, onOpenProduct }: SearchStoreCardProps) {
  const { merchant, products } = hit;
  const closed = !merchant.isOpen;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={closed ? `${merchant.name}, ${openingText(merchant)}` : merchant.name}
        onPress={() => onOpenStore(merchant)}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}>
        <AppImage source={{ uri: merchant.imageUrl }} style={closed ? [styles.logo, styles.faded] : styles.logo} />
        <View style={styles.headerCopy}>
          <AppText variant="h3" numberOfLines={1}>
            <Highlighted value={merchant.name} term={term} />
          </AppText>
          {closed ? (
            <View style={styles.closedRow}>
              <View style={styles.closedDot} />
              <AppText variant="captionStrong" color="danger" numberOfLines={1}>
                {openingText(merchant)}
              </AppText>
            </View>
          ) : (
            <MetaRow
              items={[
                { icon: 'star', label: merchant.rating.toFixed(1) },
                {
                  icon: 'clock',
                  label: formatDeliveryWindow(merchant.deliveryMinMinutes, merchant.deliveryMaxMinutes),
                },
                { icon: 'bike', label: formatDeliveryFee(merchant.deliveryFee) },
              ]}
            />
          )}
        </View>
        <Icon name="chevronRight" size={15} color={colors.textMuted} />
      </Pressable>

      {products.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.dishes}>
          {products.map(product => (
            <Pressable
              key={product.id}
              accessibilityRole="button"
              accessibilityLabel={t('app.stores.itemLabel', { name: product.name, price: formatPrice(product.price) })}
              onPress={() => onOpenProduct(product)}
              style={({ pressed }) => [styles.dish, pressed && styles.pressed]}>
              <AppImage source={{ uri: product.imageUrl }} style={closed ? [styles.dishImage, styles.faded] : styles.dishImage} />
              <AppText variant="caption" numberOfLines={2} style={styles.dishName}>
                <Highlighted value={product.name} term={term} />
              </AppText>
              <AppText variant="captionStrong" color={closed ? 'textMuted' : 'text'}>
                {formatPrice(product.price)}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** The part of the name the term matched, in bold. */
function Highlighted({ value, term }: { value: string; term: string }) {
  return (
    <>
      {highlightParts(value, term).map((part, index) =>
        part.match ? (
          // A nested Text keeps the line's size and wraps with it.
          <Text key={index} style={styles.match}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

export const SearchStoreCard = memo(SearchStoreCardBase);

const styles = StyleSheet.create({
  card: { ...surfaces.card, paddingVertical: spacing.md, gap: spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: radii.md },
  headerCopy: { flex: 1, gap: spacing.xxs },
  closedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  closedDot: { width: 7, height: 7, borderRadius: radii.pill, backgroundColor: colors.danger },
  dishes: { gap: spacing.sm, paddingHorizontal: spacing.md },
  dish: { width: DISH_WIDTH, gap: spacing.xxs },
  dishImage: {
    width: DISH_WIDTH,
    height: DISH_IMAGE_HEIGHT,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
    marginBottom: spacing.xxs,
  },
  dishName: { minHeight: 38 },
  match: { fontFamily: textVariants.h2.fontFamily, color: colors.text },
  faded: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
