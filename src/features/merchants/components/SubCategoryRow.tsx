import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppImage, AppText, Icon } from '../../../components/ui';
import { SCREEN_GUTTER, colors, radii, spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import type { SubCategory } from '../subCategories';

const PHOTO = 72;
const RING = 3;

export type SubCategoryRowProps = {
  items: readonly SubCategory[];
  picked: string | null;
  /** Called with the tapped name; tapping the picked one again clears it. */
  onPick: (name: string | null) => void;
};

/** "Browse by category": round item photos that narrow the places below. */
function SubCategoryRowBase({ items, picked, onPick }: SubCategoryRowProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.block}>
      <AppText variant="h3" style={styles.heading}>
        {t('restaurantsListing.browseCategory')}
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.track}>
        {items.map(item => {
          const isPicked = picked !== null && item.name.toLowerCase() === picked.toLowerCase();
          return (
            <Pressable
              key={item.name}
              accessibilityRole="button"
              accessibilityState={{ selected: isPicked }}
              accessibilityLabel={item.name}
              onPress={() => onPick(isPicked ? null : item.name)}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              <View style={[styles.ring, isPicked && styles.ringPicked]}>
                {item.imageUrl ? (
                  <AppImage source={{ uri: item.imageUrl }} style={styles.photo} />
                ) : (
                  <View style={[styles.photo, styles.noPhoto]}>
                    <Icon name="store" size={28} color={colors.primaryMuted} />
                  </View>
                )}
              </View>
              <AppText
                variant={isPicked ? 'captionStrong' : 'caption'}
                color={isPicked ? 'textAccent' : 'text'}
                align="center"
                numberOfLines={2}
                style={styles.name}>
                {item.name}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export const SubCategoryRow = memo(SubCategoryRowBase);

const styles = StyleSheet.create({
  // Bled to the screen edges so the row scrolls past the gutter.
  block: { marginTop: spacing.xl, marginHorizontal: -SCREEN_GUTTER },
  heading: { paddingHorizontal: SCREEN_GUTTER, marginBottom: spacing.md },
  track: { gap: spacing.md, paddingHorizontal: SCREEN_GUTTER },
  item: { width: PHOTO + RING * 2 + spacing.sm, alignItems: 'center', gap: spacing.xs },
  ring: {
    padding: RING - 1,
    borderRadius: radii.pill,
    borderWidth: RING - 1,
    borderColor: 'transparent',
  },
  ringPicked: { borderColor: colors.accent },
  photo: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  name: { fontSize: 12, lineHeight: 16 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
