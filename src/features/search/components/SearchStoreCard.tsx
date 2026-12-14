import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppImage, AppText, Badge, GradientScrim, Icon } from '../../../components/ui';
import { colors, radii, shadows, spacing, surfaces, textVariants } from '../../../theme';
import { formatDeliveryFee, formatDeliveryWindow, formatPrice } from '../../../utils';
import type { Merchant, Product } from '../../../types';
import type { SearchStoreHit } from '../../merchants/api/merchantsApi';
import { openingText } from '../../merchants/openingText';
import { t } from '../../../i18n/setup';
import { highlightParts } from '../highlight';

const DISH_WIDTH = 140;
const DISH_IMAGE_HEIGHT = 108;
const LOGO_SIZE = 62;

/** The header's wash: warm for an open store, cool grey for a closed one. */
const WASH = { open: colors.accent, closed: colors.textSubtle } as const;

export type SearchStoreCardProps = {
  hit: SearchStoreHit;
  term: string;
  onOpenStore: (merchant: Merchant) => void;
  onOpenProduct: (product: Product) => void;
  /** Items shown greyed out and not tappable, such as a sold-out shop item. */
  isItemUnavailable?: (product: Product) => boolean;
  /** Shows each item's first tag on its photo, as a category page does. */
  showTags?: boolean;
};

/**
 * One store in the search results, with the items it sells that match the
 * term beneath it: the shopper sees who offers a dish before picking one.
 * A closed store is shown faded with when it opens; its items still open,
 * and the product screen says why they cannot be added.
 */
function SearchStoreCardBase({
  hit,
  term,
  onOpenStore,
  onOpenProduct,
  isItemUnavailable,
  showTags = false,
}: SearchStoreCardProps) {
  const { merchant, products } = hit;
  const closed = !merchant.isOpen;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${merchant.name}, ${openingText(merchant)}`}
        onPress={() => onOpenStore(merchant)}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}>
        <GradientScrim from="top" intensity={0.16} color={closed ? WASH.closed : WASH.open} />

        <View style={styles.logoFrame}>
          <AppImage source={{ uri: merchant.imageUrl }} style={closed ? [styles.logo, styles.faded] : styles.logo} />
        </View>

        <View style={styles.headerCopy}>
          <View style={styles.titleRow}>
            <AppText variant="h3" numberOfLines={1} style={styles.title}>
              <Highlighted value={merchant.name} term={term} />
            </AppText>
            <View style={styles.rating}>
              <Icon name="star" size={13} color={colors.accent} />
              <AppText variant="label">{merchant.rating.toFixed(1)}</AppText>
            </View>
          </View>

          <Badge label={openingText(merchant)} tone={closed ? 'danger' : 'success'} style={styles.status} />

          {closed ? null : (
            <View style={styles.facts}>
              <Fact icon="clock" label={formatDeliveryWindow(merchant.deliveryMinMinutes, merchant.deliveryMaxMinutes)} />
              <Fact icon="bike" label={formatDeliveryFee(merchant.deliveryFee)} />
            </View>
          )}
        </View>

        <View style={styles.go}>
          <Icon name="chevronRight" size={14} color={colors.primary} />
        </View>
      </Pressable>

      {products.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.dishes}>
          {products.map(product => {
            const unavailable = isItemUnavailable?.(product) ?? false;
            const faded = closed || unavailable;
            const tag = showTags ? product.tags?.[0]?.trim() : undefined;
            return (
            <Pressable
              key={product.id}
              accessibilityRole="button"
              accessibilityLabel={t('app.stores.itemLabel', { name: product.name, price: formatPrice(product.price) })}
              accessibilityState={{ disabled: unavailable }}
              disabled={unavailable}
              onPress={() => onOpenProduct(product)}
              style={({ pressed }) => [styles.dish, pressed && styles.pressed]}>
              <View style={styles.dishMedia}>
                <AppImage
                  source={{ uri: product.imageUrl }}
                  style={faded ? [styles.dishImage, styles.faded] : styles.dishImage}
                />
                <GradientScrim from="bottom" intensity={0.7} style={styles.dishScrim} />
                <AppText variant="captionStrong" color="textInverse" style={styles.dishPrice}>
                  {formatPrice(product.price)}
                </AppText>
                {closed ? (
                  <Badge label={t('restaurantPage.closed')} tone="danger" style={styles.dishClosed} />
                ) : unavailable ? (
                  <Badge label={t('restaurantPage.outOfStock')} tone="neutral" style={styles.dishClosed} />
                ) : tag ? (
                  <Badge label={tag} tone="solid" style={styles.dishClosed} />
                ) : null}
                {faded ? null : (
                  <View style={styles.dishPlus}>
                    <Icon name="plus" size={14} color={colors.textInverse} />
                  </View>
                )}
              </View>
              <AppText variant="caption" numberOfLines={2} color={faded ? 'textMuted' : 'text'}>
                <Highlighted value={product.name} term={term} />
              </AppText>
            </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

function Fact({ icon, label }: { icon: 'clock' | 'bike'; label: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={13} color={colors.primaryMuted} />
      <AppText variant="label" color="textMuted">
        {label}
      </AppText>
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
  card: { ...surfaces.card, borderRadius: radii.xl, overflow: 'hidden', paddingBottom: spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.md,
  },
  logoFrame: {
    padding: 3,
    borderRadius: radii.lg + 3,
    backgroundColor: colors.surface,
    ...shadows.subtle,
  },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: radii.lg },
  headerCopy: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flexShrink: 1 },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  status: { paddingHorizontal: spacing.sm, paddingVertical: 3 },
  facts: { flexDirection: 'row', gap: spacing.md },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  go: {
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    ...shadows.subtle,
  },
  dishes: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  dish: { width: DISH_WIDTH, gap: spacing.sm },
  dishMedia: {
    width: DISH_WIDTH,
    height: DISH_IMAGE_HEIGHT,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  dishImage: { width: DISH_WIDTH, height: DISH_IMAGE_HEIGHT },
  dishScrim: { top: '45%' },
  dishPrice: { position: 'absolute', left: spacing.sm, bottom: spacing.sm },
  dishPlus: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  dishClosed: {
    position: 'absolute',
    left: spacing.sm,
    top: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  match: { fontFamily: textVariants.h2.fontFamily, color: colors.text },
  faded: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
