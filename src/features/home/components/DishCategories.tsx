import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppImage, AppText, GradientScrim, Skeleton } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, shadows, spacing } from '../../../theme';
import type { DishCategory } from '../../../types';
import { t } from '../../../i18n/setup';

/** Tiles held while the categories load: two rows of the grid. */
const LOADING_TILES = 6;

export type DishCategoriesProps = {
  dishes: readonly DishCategory[];
  loading?: boolean;
  onSelect: (dish: DishCategory) => void;
};

const placesText = (dish: DishCategory) => t('app.home.places', { count: dish.storeCount });

/** "Categories": square photo tiles for browsing by dish (Storefront/GetDishCategories). */
function DishCategoriesBase({ dishes, loading = false, onSelect }: DishCategoriesProps) {
  if (loading) {
    return (
      <View style={styles.grid}>
        {Array.from({ length: LOADING_TILES }, (_, index) => (
          <View key={index} style={styles.cell}>
            <Skeleton style={styles.loadingTile} radius={radii.lg} />
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.grid}>
      {dishes.map(dish => (
        <Pressable
          key={dish.name}
          accessibilityRole="button"
          accessibilityLabel={`${dish.name}, ${placesText(dish)}`}
          onPress={() => onSelect(dish)}
          style={({ pressed }) => [styles.cell, pressed && styles.pressed]}>
          <View style={styles.card}>
            {dish.imageUrl ? <AppImage source={{ uri: dish.imageUrl }} style={styles.art} /> : null}
            <GradientScrim from="bottom" intensity={0.85} />

            <View style={styles.caption}>
              <AppText variant="captionStrong" color="textInverse" numberOfLines={2}>
                {dish.name}
              </AppText>
              <AppText variant="label" color="textInverse" style={styles.count}>
                {placesText(dish)}
              </AppText>
            </View>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    paddingHorizontal: SCREEN_GUTTER,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md,
  },
  cell: { width: '33.333%', paddingHorizontal: spacing.xs },
  card: {
    aspectRatio: 1,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.primaryDark,
    ...shadows.subtle,
  },
  // Unsets the skeleton's own fixed height so the tile stays square.
  loadingTile: { height: undefined, aspectRatio: 1 },
  art: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  caption: { flex: 1, justifyContent: 'flex-end', padding: spacing.sm },
  count: { opacity: 0.75 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
});

export const DishCategories = memo(DishCategoriesBase);
