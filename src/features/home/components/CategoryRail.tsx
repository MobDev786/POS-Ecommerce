import React, { memo, useCallback, useEffect } from 'react';
import { FlatList, Pressable, StyleSheet, View, type ListRenderItem } from 'react-native';
import Animated, {
  Easing,
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AppText, Skeleton } from '../../../components/ui';
import { SCREEN_GUTTER } from '../../../theme';
import { fontFamilies } from '../../../theme/typography';
import type { Category } from '../../../types';
import { t } from '../../../i18n/setup';
import { categoryFallbackFor, categoryPhotoFor } from '../categoryArt';
import { CATEGORY_TILE_SIZE, CategoryTile } from './CategoryTile';

/** The web storefront's brand colours for this row. */
const CHERRY = '#dc841f';
const INK = '#05314a';

export const CATEGORY_ITEM_WIDTH = 82;
const GAP = 8;
const SKELETON_COUNT = 8;

export type CategoryRailProps = {
  categories: readonly Category[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  selectedSlug?: string;
  onSelect: (category: Category) => void;
};

/** The orange dot beside "Explore", breathing slowly. */
function PulsingDot() {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!reduceMotion) {
      pulse.value = withRepeat(withTiming(0.35, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    }
  }, [pulse, reduceMotion]);

  const style = useAnimatedStyle(() => ({ opacity: pulse.value, transform: [{ scale: 0.8 + pulse.value * 0.2 }] }));
  return <Animated.View style={[styles.dot, style]} />;
}

function RailSkeleton() {
  return (
    <View style={styles.skeletonRow}>
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <View key={index} style={styles.item}>
          <Skeleton width={CATEGORY_TILE_SIZE} height={CATEGORY_TILE_SIZE} radius={24} />
          <Skeleton width={48} height={10} radius={5} />
        </View>
      ))}
    </View>
  );
}

/** The business types at the top of Home — "What are you looking for?". */
function CategoryRailBase({ categories, loading, failed, onRetry, selectedSlug, onSelect }: CategoryRailProps) {
  const reduceMotion = useReducedMotion();

  const renderItem = useCallback<ListRenderItem<Category>>(
    ({ item, index }) => {
      const isSelected = item.slug === selectedSlug;
      const typeId = Number(item.id);
      return (
        <Animated.View entering={reduceMotion ? undefined : FadeInUp.delay(150 + index * 45).duration(350)}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={item.name}
            onPress={() => onSelect(item)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <CategoryTile id={item.slug} photo={categoryPhotoFor(typeId)} fallback={categoryFallbackFor(item.name)} />
            <AppText
              numberOfLines={2}
              align="center"
              style={[styles.label, isSelected && styles.labelActive]}>
              {item.name}
            </AppText>
          </Pressable>
        </Animated.View>
      );
    },
    [selectedSlug, onSelect, reduceMotion],
  );

  let body: React.ReactNode;
  if (loading && !categories) {
    body = <RailSkeleton />;
  } else if (failed && !categories?.length) {
    body = (
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.error}>
        <AppText style={styles.errorText}>{t('app.home.categoriesFailed')}</AppText>
        <AppText style={styles.retry}>{t('restaurantPage.tryAgain')}</AppText>
      </Pressable>
    );
  } else {
    body = (
      <>
        <FlatList
          horizontal
          data={categories}
          renderItem={renderItem}
          keyExtractor={item => item.slug}
          showsHorizontalScrollIndicator={false}
          snapToInterval={CATEGORY_ITEM_WIDTH + GAP}
          decelerationRate="fast"
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={Gap}
          initialNumToRender={SKELETON_COUNT}
        />
        <AppText style={styles.hint}>{t('app.home.swipeToExplore')}</AppText>
      </>
    );
  }

  return (
    <View>
      <View style={styles.header}>
        <View style={styles.eyebrowRow}>
          <PulsingDot />
          <AppText style={styles.eyebrow}>{t('app.home.explore')}</AppText>
        </View>
        <AppText style={styles.title}>{t('headings.categoryRail')}</AppText>
      </View>
      {body}
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  header: { paddingHorizontal: SCREEN_GUTTER, gap: 2 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: CHERRY },
  eyebrow: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: CHERRY,
  },
  title: { fontFamily: fontFamilies.semibold, fontSize: 23, lineHeight: 30, letterSpacing: -0.3, color: INK },
  list: { paddingHorizontal: SCREEN_GUTTER - GAP / 2, paddingVertical: GAP },
  skeletonRow: { flexDirection: 'row', gap: GAP, paddingHorizontal: SCREEN_GUTTER - GAP / 2, paddingVertical: GAP, overflow: 'hidden' },
  item: { width: CATEGORY_ITEM_WIDTH, alignItems: 'center', gap: 6 },
  gap: { width: GAP },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: 11,
    lineHeight: 14,
    color: INK,
    opacity: 0.65,
  },
  labelActive: { fontFamily: fontFamilies.bold, opacity: 1 },
  hint: {
    paddingHorizontal: SCREEN_GUTTER,
    fontFamily: fontFamilies.bold,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: INK,
    opacity: 0.25,
  },
  error: { paddingHorizontal: SCREEN_GUTTER, paddingVertical: 12, gap: 4 },
  errorText: { fontFamily: fontFamilies.semibold, fontSize: 13, lineHeight: 18, color: CHERRY },
  retry: { fontFamily: fontFamilies.bold, fontSize: 13, lineHeight: 18, color: INK, textDecorationLine: 'underline' },
});

export const CategoryRail = memo(CategoryRailBase);
