import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip } from '../../../components/ui';
import { spacing } from '../../../theme';
import type { RecipeIngredient } from '../../../types';
import { t } from '../../../i18n/setup';

export type RecipeIngredientsProps = {
  ingredients: readonly RecipeIngredient[];
  removedIds: readonly string[];
  onToggle: (ingredient: RecipeIngredient) => void;
};

/**
 * Every ingredient as a chip, as on the web storefront. Optional ones can be
 * tapped out ("No onions") and back in; required ones are shown, not tappable.
 */
function RecipeIngredientsBase({ ingredients, removedIds, onToggle }: RecipeIngredientsProps) {
  const canRemoveAny = ingredients.some(ingredient => !ingredient.isRequired);

  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <AppText variant="h3">{t('item.ingredients')}</AppText>
        {canRemoveAny ? (
          <AppText variant="caption" color="textMuted">
            {t('app.stores.tapIngredient')}
          </AppText>
        ) : null}
      </View>

      <View style={styles.chips}>
        {ingredients.map(ingredient => {
          const isRemoved = removedIds.includes(ingredient.id);
          return (
            <Chip
              key={ingredient.id}
              label={isRemoved ? t('app.stores.without', { ingredient: ingredient.name.toLowerCase() }) : ingredient.name}
              selected={isRemoved}
              onPress={ingredient.isRequired ? undefined : () => onToggle(ingredient)}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  header: { gap: spacing.xxs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

export const RecipeIngredients = memo(RecipeIngredientsBase);
