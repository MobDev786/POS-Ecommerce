import React, { memo, useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import type { ProductOption, RecipeIngredient } from '../../../types';
import { t } from '../../../i18n/setup';
import { removalGroup } from '../recipeRemoval';
import { OptionGroupBlock } from './OptionGroupBlock';

export type RecipeIngredientsProps = {
  productName: string;
  ingredients: readonly RecipeIngredient[];
  removedIds: readonly string[];
  onToggle: (ingredient: RecipeIngredient) => void;
};

/**
 * As on the web storefront: every ingredient as a chip, to read, then the ones
 * that may be left out as an optional "Remove from …" block of checkboxes. A
 * ticked ingredient's chip turns orange and crossed out, so the change shows in both places.
 */
function RecipeIngredientsBase({ productName, ingredients, removedIds, onToggle }: RecipeIngredientsProps) {
  const group = useMemo(
    () => removalGroup(ingredients, t('app.stores.removeFrom', { name: productName })),
    [ingredients, productName],
  );

  const handleToggle = useCallback(
    (_group: unknown, option: ProductOption) => {
      const ingredient = ingredients.find(candidate => candidate.id === String(option.id));
      if (ingredient) {
        onToggle(ingredient);
      }
    },
    [ingredients, onToggle],
  );

  return (
    <>
      <View style={styles.block}>
        <AppText variant="h3">{t('item.ingredients')}</AppText>
        <View style={styles.chips}>
          {ingredients.map(ingredient => {
            const isRemoved = removedIds.includes(ingredient.id);
            return (
              <Chip
                key={ingredient.id}
                label={ingredient.name}
                struck={isRemoved}
                style={isRemoved ? undefined : styles.chip}
                accessibilityLabel={
                  isRemoved ? t('app.stores.without', { ingredient: ingredient.name.toLowerCase() }) : undefined
                }
              />
            );
          })}
        </View>
      </View>

      {group ? (
        <OptionGroupBlock
          group={group}
          subtitle={t('app.stores.leaveOutHint')}
          selectedIds={group.options.filter(option => removedIds.includes(String(option.id))).map(option => option.id)}
          onToggle={handleToggle}
          checkboxes
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  // Filled, borderless pills: lighter than outlined ones.
  chip: { backgroundColor: colors.surfaceMuted, borderColor: colors.surfaceMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

export const RecipeIngredients = memo(RecipeIngredientsBase);
