import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFooterInset } from '../../../hooks/useFooterInset';

import { QueryBoundary, Screen } from '../../../components/layout';
import {
  AppImage,
  AppText,
  Badge,
  Button,
  Icon,
  IconButton,
  OPTION_ROW_HEIGHT,
  QuantityStepper,
  Skeleton,
  SkeletonFill,
  SkeletonLines,
  SkeletonOptionRow,
  SkeletonScreen,
} from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing } from '../../../theme';
import { formatPrice, formatUnitPrice } from '../../../utils';
import { useAppDispatch } from '../../../store/hooks';
import { decodeMerchantId } from '../../../services/remote/mappers/common';
import type { RecipeExtraGroup } from '../../../types';
import { lineAdded, recipeLineAdded } from '../../basket/basketSlice';
import { buildRecipeAdd } from '../../basket/recipeLines';
import { useBasketSwitchGuard } from '../../dineIn/useBasketSwitchGuard';
import { useTableGuard } from '../../dineIn/useTableGuard';
import { closedStoreNotice } from '../openingText';
import type { RootStackParamList } from '../../../navigation/types';
import { useGetMerchantQuery, useGetProductQuery, useGetRecipeQuery } from '../api/merchantsApi';
import { OptionGroupBlock } from '../components/OptionGroupBlock';
import { RecipeIngredients } from '../components/RecipeIngredients';
import { useProductSelection } from '../hooks/useProductSelection';
import { useRecipeSelection } from '../hooks/useRecipeSelection';
import { t } from '../../../i18n/setup';

/** The web's wording: recipe extras are always optional. */
const extrasSubtitle = (group: RecipeExtraGroup) =>
  group.max === 1
    ? t('item.chooseOneOptional')
    : Number.isFinite(group.max)
      ? t('item.chooseUpTo', { count: group.max })
      : t('app.stores.chooseAny');

/**
 * Product sheet, presented as a modal.
 *
 * Handles both shapes from the design: a configurable restaurant item with
 * option groups, and a grocery item that has none and instead shows its unit
 * facts. The difference is entirely data — an empty `optionGroups`.
 */
export function ProductScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const footerInset = useFooterInset();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Product'>>();
  const dispatch = useAppDispatch();

  const query = useGetProductQuery(params.productId);
  const { data: merchantDetail } = useGetMerchantQuery(params.merchantId);

  // A product is a recipe only if this says so: the catalogue has no flag.
  const recipeQuery = useGetRecipeQuery(params.productId);
  const recipe = recipeQuery.data ?? null;

  const groups = query.data?.optionGroups ?? [];
  const selection = useProductSelection(query.data?.product, groups);
  const recipeSelection = useRecipeSelection(recipe, query.data?.product.price ?? 0);

  const unitPrice = recipe ? recipeSelection.unitPrice : selection.unitPrice;
  // Wait for the recipe so a recipe item is never added without its choices;
  // if it fails to load, the item can still be ordered as it is.
  // A closed store's items can be looked at but not added.
  const closed = merchantDetail ? closedStoreNotice(merchantDetail.merchant) : null;
  const canAdd = selection.isValid && !recipeQuery.isLoading && !recipe?.isUnavailable && !closed;

  const guardBasketSwitch = useBasketSwitchGuard();
  const tableGuard = useTableGuard(params.merchantId);

  const addToBasket = useCallback(() => {
    const product = query.data?.product;
    if (!product || !merchantDetail) {
      return;
    }

    guardBasketSwitch(merchantDetail.merchant.id, () => {
      if (recipe) {
        const merchant = merchantDetail.merchant;
        dispatch(
          recipeLineAdded({
            merchantId: merchant.id,
            merchantName: merchant.name,
            merchantImageUrl: merchant.imageUrl,
            siteHash: merchantDetail.siteHash,
            ...buildRecipeAdd({
              product,
              merchantId: merchant.id,
              siteHash: merchantDetail.siteHash ?? '',
              outletId: decodeMerchantId(merchant.id).outletID,
              recipe,
              removedIds: recipeSelection.removedIds,
              extraIds: recipeSelection.extraIds,
              quantity: selection.quantity,
            }),
          }),
        );
        navigation.goBack();
        return;
      }

      dispatch(
        lineAdded({
          merchantId: merchantDetail.merchant.id,
          merchantName: merchantDetail.merchant.name,
          merchantImageUrl: merchantDetail.merchant.imageUrl,
          siteHash: merchantDetail.siteHash,
          line: {
            productId: product.id,
            name: product.name,
            imageUrl: product.imageUrl,
            unitPrice: selection.unitPrice,
            quantity: selection.quantity,
            optionsSummary: selection.optionsSummary,
            stock: product.stock,
            categoryId: product.categoryId,
          },
        }),
      );
      navigation.goBack();
    });
  }, [
    query.data,
    merchantDetail,
    selection,
    recipe,
    recipeSelection,
    dispatch,
    navigation,
    guardBasketSwitch,
  ]);

  return (
    <Screen edges={[]} background="surface">
      <QueryBoundary {...query} skeleton={<ProductSkeleton onBack={navigation.goBack} backTop={insets.top + spacing.sm} />} errorTitle={t('app.stores.itemFailed')}>
        {({ product, optionGroups }) => {
          const hasOptions = optionGroups.length > 0;
          const isDiscounted = product.originalPrice !== undefined;

          return (
            <>
              <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}>
                <View>
                  <AppImage source={{ uri: product.imageUrl }} style={styles.image} />
                </View>

                <View style={styles.sheet}>
                  <View style={styles.grabber} />
                  {product.isPopular ? <Badge label={t('app.stores.popular')} tone="accent" /> : null}

                  <AppText variant="display">{product.name}</AppText>

                  {merchantDetail ? (
                    <View style={styles.storeRow}>
                      <Icon name="store" size={15} color={colors.textMuted} />
                      <AppText variant="caption" color="textMuted" numberOfLines={1} style={styles.storeName}>
                        {merchantDetail.merchant.name}
                      </AppText>
                    </View>
                  ) : null}

                  <View style={styles.priceRow}>
                    <AppText variant="priceLarge">{formatPrice(product.price)}</AppText>
                    {isDiscounted ? (
                      <>
                        <AppText variant="price" color="textSubtle" style={styles.strike}>
                          {formatPrice(product.originalPrice!)}
                        </AppText>
                        <Badge
                          label={t('app.stores.saveAmount', { amount: formatPrice(product.originalPrice! - product.price) })}
                          tone="success"
                        />
                      </>
                    ) : null}
                  </View>

                  {product.description ? (
                    <AppText variant="body" color="textMuted" style={styles.description}>
                      {product.description}
                    </AppText>
                  ) : null}
                </View>

                {recipeQuery.isLoading ? (
                  <View style={[styles.groups, styles.card]}>
                    <Skeleton height={22} width="40%" />
                    <Skeleton height={36} />
                    <Skeleton height={120} radius={14} />
                  </View>
                ) : recipeQuery.isError ? (
                  <View style={styles.groups}>
                  <View style={[styles.card, styles.recipeError]}>
                    <AppText variant="body" color="textMuted">
                      {t('app.stores.choicesFailed')}
                    </AppText>
                    <Button label={t('checkout.retry')} fullWidth={false} onPress={recipeQuery.refetch} />
                  </View>
                  </View>
                ) : recipe ? (
                  <View style={styles.groups}>
                    {recipe.isUnavailable ? (
                      <View style={styles.dangerBanner}>
                        <Icon name="clock" size={18} color={colors.danger} />
                        <AppText variant="bodyStrong" color="danger" style={styles.flex}>
                          {t('item.unavailable')}
                        </AppText>
                      </View>
                    ) : null}
                    {recipe.ingredients.length > 0 ? (
                      <RecipeIngredients
                        productName={product.name}
                        ingredients={recipe.ingredients}
                        removedIds={recipeSelection.removedIds}
                        onToggle={recipeSelection.toggleRemoved}
                      />
                    ) : null}
                    {recipeSelection.optionGroups.map((group, index) => (
                      <OptionGroupBlock
                        key={group.id}
                        group={group}
                        subtitle={extrasSubtitle(recipe.extraGroups[index])}
                        selectedIds={recipeSelection.picks[group.id] ?? []}
                        onToggle={recipeSelection.togglePick}
                      />
                    ))}
                  </View>
                ) : hasOptions ? (
                  <View style={styles.groups}>
                    {optionGroups.map(group => (
                      <OptionGroupBlock
                        key={group.id}
                        group={group}
                        selectedIds={selection.selections[group.id] ?? []}
                        onToggle={selection.toggleOption}
                      />
                    ))}
                  </View>
                ) : (
                  <View style={styles.facts}>
                    {product.unitPrice !== undefined && product.unitLabel ? (
                      <Fact
                        label={t('item.unitPrice')}
                        value={formatUnitPrice(product.unitPrice, product.unitLabel)}
                      />
                    ) : null}
                    <Fact label={t('item.size')} value={product.name.split(', ').pop() ?? '—'} />
                    {merchantDetail ? (
                      <Fact label={t('app.stores.soldBy')} value={merchantDetail.merchant.name} last />
                    ) : null}
                  </View>
                )}
              </ScrollView>

              {/* Pinned, so it stays in reach (and off the status bar) while scrolling. */}
              <View style={[styles.closeBar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
                <IconButton name="close" accessibilityLabel={t('checkout.close')} onPress={navigation.goBack} />
              </View>

              <View style={[styles.footer, { paddingBottom: footerInset }]}>
                {closed ? (
                  <View style={styles.dangerBanner} accessibilityLiveRegion="polite">
                    <Icon name="clock" size={18} color={colors.danger} />
                    <View style={styles.flex}>
                      <AppText variant="bodyStrong" color="danger">
                        {closed.title}
                      </AppText>
                      {closed.opens ? (
                        <AppText variant="caption" color="textMuted">
                          {closed.opens}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                ) : null}
                {tableGuard.away ? (
                  // At this restaurant's table, not confirmed there: look, don't add.
                  <Button
                    label={t('venueCheck.farHint')}
                    variant="outline"
                    onPress={tableGuard.allow}
                  />
                ) : (
                <View style={styles.footerRow}>
                <QuantityStepper
                  quantity={selection.quantity}
                  min={1}
                  onIncrement={selection.increment}
                  onDecrement={selection.decrement}
                />
                <Button
                  label={t('app.stores.addToBasket')}
                  trailingLabel={formatPrice(unitPrice * selection.quantity)}
                  disabled={!canAdd}
                  style={styles.addButton}
                  onPress={addToBasket}
                />
                </View>
                )}
              </View>
            </>
          );
        }}
      </QueryBoundary>
    </Screen>
  );
}

function Fact({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.fact, last && styles.factLast]}>
      <AppText variant="body" color="textMuted">
        {label}
      </AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

/** The photo, name, price and description, then choices to the bottom. */
function ProductSkeleton({ onBack, backTop }: { onBack: () => void; backTop: number }) {
  return (
    <SkeletonScreen exit={{ onPress: onBack, icon: 'close', top: backTop }}>
      <Skeleton height={280} radius={0} />
      <View style={styles.skeletonBody}>
        <Skeleton width="70%" height={26} radius={radii.md} />
        <Skeleton width={80} height={20} />
        <SkeletonLines widths={['95%', '88%', '55%']} />
        <View style={styles.skeletonGroup}>
          <Skeleton width="45%" height={18} />
          <SkeletonFill
            itemHeight={OPTION_ROW_HEIGHT}
            gap={spacing.sm}
            renderItem={index => <SkeletonOptionRow index={index} />}
          />
        </View>
      </View>
    </SkeletonScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: spacing.huge * 2 },
  image: { height: 320 },
  closeBar: { position: 'absolute', right: SCREEN_GUTTER },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    marginTop: -spacing.md,
    marginBottom: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },

  // The details sheet slides up over the photo, rounded like a card.
  sheet: {
    marginTop: -radii.xxl,
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
    marginHorizontal: 0,
  },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  storeName: { flexShrink: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap', marginTop: spacing.xs },
  strike: { textDecorationLine: 'line-through' },
  description: { marginTop: spacing.xs },

  // Open sections on the white page, spaced apart rather than boxed in.
  groups: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.xl,
    gap: spacing.xxl,
  },
  card: { gap: spacing.md },
  dangerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.dangerSurface,
  },

  facts: {
    marginHorizontal: SCREEN_GUTTER,
    marginTop: spacing.xl,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface,
  },
  factLast: { borderBottomWidth: 0 },

  // A floating bar: rounded top, lifted off the page by a shadow.
  footer: {
    gap: spacing.md,
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.lg,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 16,
  },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  addButton: { flex: 1 },
  recipeError: { alignItems: 'flex-start' },

  skeletonBody: { padding: SCREEN_GUTTER, gap: spacing.lg },
  skeletonGroup: { marginTop: spacing.sm, gap: spacing.md },
});
