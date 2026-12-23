import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useFooterInset } from '../../../hooks/useFooterInset';

import { Screen, ScreenHeader } from '../../../components/layout';
import {
  AppImage,
  AppText,
  EmptyState,
  Icon,
  QuantityStepper,
} from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatPrice } from '../../../utils';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import type { RootStackParamList } from '../../../navigation/types';
import {
  basketCleared,
  deliverySlotChosen,
  lineQuantityChanged,
  selectBasket,
  selectBasketStores,
  selectBasketSummary,
  selectDeliverySlot,
  type BasketLine,
} from '../basketSlice';
import { lineKey } from '../recipeLines';
import { useAddressBook } from '../../addresses/addressBook';
import { addressSummary } from '../../addresses/addressRules';
import { DeliveryTimeSheet } from '../components/DeliveryTimeSheet';
import { TableOrderFooter } from '../../dineIn/components/TableOrderFooter';
import { DeliveryOrderFooter } from '../../checkout/components/DeliveryOrderFooter';
import { selectActiveTable } from '../../dineIn/dineInSlice';
import { TableAwayPanel } from '../../dineIn/components/TableAwayPanel';
import { isTableBasket } from '../../dineIn/tableCheckout';
import type { LinePromotion } from '../../promotions/promotionEngine';
import { useBasketPromotions } from '../../promotions/useBasketPromotions';
import type { Money } from '../../../utils/format';
import { IN_PROGRESS } from '../../ordersInProgress/copy';
import { OrdersInProgressList } from '../../ordersInProgress/components/OrdersInProgressList';
import { selectOrdersOnCard } from '../../ordersInProgress/ordersInProgressSlice';
import { AddressPickerSheet } from '../../addresses/components/AddressPickerSheet';
import { t } from '../../../i18n/setup';
import { features } from '../../../config/features';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** VAT is included in Maltese prices; this is the portion, not an addition. */
const VAT_RATE = 0.18;

export function BasketScreen() {
  const navigation = useNavigation<Navigation>();
  const footerInset = useFooterInset();
  const dispatch = useAppDispatch();

  const basket = useAppSelector(selectBasket);
  const summary = useAppSelector(selectBasketSummary);
  const scheduledFor = useAppSelector(selectDeliverySlot);
  const { defaultAddress } = useAddressBook();
  const [whenOpen, setWhenOpen] = useState(false);
  const [addressesOpen, setAddressesOpen] = useState(false);
  const activeTable = useAppSelector(state => selectActiveTable(state));
  // A table order has no delivery: no address, slot, fee, promo or payment.
  const stores = useAppSelector(selectBasketStores);
  const hasOrdersInProgress = useAppSelector(state => selectOrdersOnCard(state).length > 0);
  const table = isTableBasket(activeTable, stores) ? activeTable : null;
  const venue = useAppSelector(state => state.dineIn.venue);
  // Loaded fresh each time the basket opens, as the web does at checkout.
  const promotions = useBasketPromotions({ fresh: true });

  const setQuantity = useCallback(
    (line: BasketLine, quantity: number) => {
      dispatch(lineQuantityChanged({ productId: line.productId, key: lineKey(line), quantity }));
    },
    [dispatch],
  );

  const clear = useCallback(() => {
    dispatch(basketCleared());
    navigation.goBack();
  }, [dispatch, navigation]);

  if (summary.isEmpty) {
    return (
      <Screen edges={['top']}>
        <ScreenHeader title={t('headings.checkout.basket')} />
        {/* Orders placed from this basket wait above, even once it is empty;
            the message takes the space left, centred in it (all of it when
            no order is shown). */}
        <ScrollView contentContainerStyle={[styles.content, styles.grow]} showsVerticalScrollIndicator={false}>
          {hasOrdersInProgress ? <OrdersInProgressList /> : null}
          <EmptyState
            icon="bag"
            title={t('headings.checkout.empty')}
            body={t('checkout.basketEmptyMessage')}
            actionLabel={t('orders.empty.action')}
            onAction={navigation.goBack}
          />
        </ScrollView>
      </Screen>
    );
  }

  // A table basket waits until the customer is confirmed at the restaurant.
  if (table && venue !== 'here') {
    return (
      <Screen edges={['top']}>
        <ScreenHeader title={t('app.checkout.orderingToTable', { table: table.tableId })} />
        <ScrollView contentContainerStyle={styles.grow} showsVerticalScrollIndicator={false}>
          <TableAwayPanel table={table} />
        </ScrollView>
      </Screen>
    );
  }

  const discount = promotions.discount;
  const vat = Math.round((summary.subtotal - discount) * VAT_RATE);
  // An extra's row names the recipe line it was chosen on.
  const recipeNames = new Map(
    basket.lines.flatMap(line => (line.recipe ? [[line.recipe.key, line.name] as const] : [])),
  );
  const total = (table ? summary.subtotal : summary.total) - discount;

  return (
    <Screen edges={['top']}>
      <ScreenHeader
        title={table ? t('app.checkout.orderingToTable', { table: table.tableId }) : t('headings.checkout.basket')}
        subtitle={stores.length > 1 ? t('app.checkout.stores', { count: stores.length }) : (summary.merchantName ?? undefined)}
        action={
          <Pressable accessibilityRole="button" hitSlop={8} onPress={clear}>
            <AppText variant="captionStrong" color="textAccent">
              {t('app.checkout.clear')}
            </AppText>
          </Pressable>
        }
      />

      {table ? null : <ProgressBar />}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {hasOrdersInProgress ? (
          <>
            <OrdersInProgressList />
            <AppText variant="h2" style={styles.sectionTitle}>
              {IN_PROGRESS.basketHeading}
            </AppText>
          </>
        ) : null}

        <View style={styles.card}>
          {stores.map((store, storeIndex) => (
            <View key={store.merchantId} style={storeIndex > 0 ? styles.storeDivider : undefined}>
              {/* Each store is its own order; its lines and subtotal together. */}
              {stores.length > 1 ? (
                <View style={styles.storeHeader}>
                  <AppText variant="bodyStrong" numberOfLines={1} style={styles.storeName}>
                    {store.merchantName}
                  </AppText>
                  <AppText variant="caption" color="textMuted">
                    {formatPrice(store.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0))}
                  </AppText>
                </View>
              ) : null}
              {store.lines.map((line, index) => (
                <View
                  key={lineKey(line)}
                  style={[styles.line, index === store.lines.length - 1 && styles.lineLast]}>
                  <AppImage source={{ uri: line.imageUrl }} style={styles.thumb} />

                  <View style={styles.lineBody}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {line.name}
                    </AppText>
                    {line.recipeExtra || line.optionsSummary ? (
                      <AppText variant="caption" color="textMuted" numberOfLines={1}>
                        {line.recipeExtra
                          ? t('app.checkout.extraFor', { item: recipeNames.get(line.recipeExtra.parentKey) ?? '' })
                          : line.optionsSummary}
                      </AppText>
                    ) : null}
                    <LinePrice
                      amount={line.unitPrice * line.quantity}
                      promotion={promotions.byLine[lineKey(line)]}
                    />
                  </View>

                  <QuantityStepper
                    compact
                    quantity={line.quantity}
                    onIncrement={() => setQuantity(line, line.quantity + 1)}
                    onDecrement={() => setQuantity(line, line.quantity - 1)}
                  />
                </View>
              ))}
            </View>
          ))}

          <Pressable
            accessibilityRole="button"
            onPress={navigation.goBack}
            style={styles.addMore}>
            <Icon name="plus" size={16} color={colors.accentPressed} />
            <AppText variant="captionStrong" color="textAccent">
              {t('app.checkout.addMore')}
            </AppText>
          </Pressable>
        </View>

        {table ? null : (
          <>
            <AppText variant="h2" style={styles.sectionTitle}>
              {t('checkout.deliveryDetails')}
            </AppText>

            <View style={styles.card}>
              <DetailRow
                icon="pin"
                label={t('checkout.deliveryAddress')}
                value={defaultAddress ? addressSummary(defaultAddress) : t('app.checkout.addDeliveryAddress')}
                action={defaultAddress ? undefined : t('restaurantsListing.add')}
                onChange={() =>
                  defaultAddress
                    ? setAddressesOpen(true)
                    : navigation.navigate('AddressForm', {})
                }
              />
              <DetailRow
                icon="clock"
                label={t('app.checkout.when')}
                value={scheduledFor ? `${scheduledFor.label} · ${scheduledFor.detail}` : t('app.checkout.standard')}
                onChange={() => setWhenOpen(true)}
                last={!features.payments}
              />
              {features.payments ? (
                <DetailRow icon="card" label={t('orders.payment')} value="Visa •••• 4421" onChange={() => {}} last />
              ) : null}
            </View>

          </>
        )}

        <View style={styles.card}>
          <TotalRow label={t('checkout.subtotal')} value={formatPrice(summary.subtotal)} />
          {discount > 0 ? <TotalRow label={t('checkout.youSaved')} value={`−${formatPrice(discount)}`} saving /> : null}
          {table ? null : <TotalRow label={t('checkout.delivery')} value={formatPrice(basket.deliveryFee)} />}
          <TotalRow label={t('app.checkout.vatIncluded', { percent: VAT_RATE * 100 })} value={formatPrice(vat)} />
          <View style={styles.totalDivider} />
          <TotalRow label={t('checkout.total')} value={formatPrice(total)} emphasis />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: footerInset }]}>
        {table ? (
          <TableOrderFooter table={table} total={total} promotions={promotions} />
        ) : (
          <DeliveryOrderFooter total={total} promotions={promotions} />
        )}
      </View>

      <DeliveryTimeSheet
        visible={whenOpen}
        standardLabel={t('app.checkout.standardTime')}
        value={scheduledFor}
        onChange={slot => dispatch(deliverySlotChosen(slot))}
        onClose={() => setWhenOpen(false)}
      />

      <AddressPickerSheet visible={addressesOpen} onClose={() => setAddressesOpen(false)} />
    </Screen>
  );
}

/** "1 Review —— 2 Confirm" step indicator from the design. */
function ProgressBar() {
  return (
    <View style={styles.progress}>
      <View style={styles.step}>
        <View style={[styles.stepDot, styles.stepDotActive]}>
          <AppText variant="label" color="textInverse">
            1
          </AppText>
        </View>
        <AppText variant="captionStrong">{t('checkout.review')}</AppText>
      </View>

      <View style={styles.progressTrack}>
        <View style={styles.progressFill} />
      </View>

      <View style={styles.step}>
        <View style={styles.stepDot}>
          <AppText variant="label" color="textMuted">
            2
          </AppText>
        </View>
        <AppText variant="captionStrong" color="textMuted">
          {t('checkout.confirm')}
        </AppText>
      </View>
    </View>
  );
}

function DetailRow({
  icon,
  label,
  value,
  onChange,
  action = t('checkout.change'),
  last = false,
}: {
  icon: 'pin' | 'clock' | 'card';
  label: string;
  value: string;
  onChange: () => void;
  /** The button's word: "Change" unless there is nothing to change yet. */
  action?: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.detailRow, last && styles.lineLast]}>
      <View style={styles.detailIcon}>
        <Icon name={icon} size={17} color={colors.accentPressed} />
      </View>
      <View style={styles.detailCopy}>
        <AppText variant="caption" color="textMuted">
          {label}
        </AppText>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {value}
        </AppText>
      </View>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={onChange}>
        <AppText variant="captionStrong" color="textAccent">
          {action}
        </AppText>
      </Pressable>
    </View>
  );
}

function TotalRow({
  label,
  value,
  emphasis = false,
  saving = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  /** A promotion's saving, in the success colour as on the web. */
  saving?: boolean;
}) {
  return (
    <View style={styles.totalRow}>
      <AppText
        variant={emphasis ? 'h2' : saving ? 'bodyStrong' : 'body'}
        color={emphasis ? 'text' : saving ? 'success' : 'textMuted'}>
        {label}
      </AppText>
      <AppText variant={emphasis ? 'priceLarge' : 'price'} color={saving ? 'success' : undefined}>
        {value}
      </AppText>
    </View>
  );
}

/** A line's price; with a promotion, the old price struck through, the new one and its name. */
function LinePrice({ amount, promotion }: { amount: Money; promotion?: LinePromotion }) {
  if (!promotion) {
    return <AppText variant="price">{formatPrice(amount)}</AppText>;
  }
  return (
    <View>
      <View style={styles.priceRow}>
        <AppText variant="price">{formatPrice(Math.max(amount - promotion.amount, 0))}</AppText>
        <AppText variant="caption" color="textSubtle" style={styles.struck}>
          {formatPrice(amount)}
        </AppText>
      </View>
      <AppText variant="caption" color="success" numberOfLines={1}>
        {promotion.names.join(', ')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: SCREEN_GUTTER, paddingBottom: spacing.huge, gap: spacing.lg },
  grow: { flexGrow: 1 },

  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: SCREEN_GUTTER,
    paddingBottom: spacing.lg,
  },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  stepDotActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  progressTrack: { flex: 1, height: 3, borderRadius: radii.pill, backgroundColor: colors.border },
  progressFill: { width: '50%', height: 3, borderRadius: radii.pill, backgroundColor: colors.accent },

  card: {
    paddingHorizontal: spacing.lg,
    ...surfaces.card,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  lineLast: { borderBottomWidth: 0 },
  thumb: { width: 54, height: 54, borderRadius: radii.md },
  lineBody: { flex: 1, gap: spacing.xxs },
  addMore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },

  sectionTitle: { marginTop: spacing.xs },
  storeHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md },
  storeName: { flex: 1 },
  storeDivider: { borderTopWidth: 1, borderTopColor: colors.border },

  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  detailIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailCopy: { flex: 1, gap: spacing.xxs },

  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  struck: { textDecorationLine: 'line-through' },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  totalDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider },

  footer: {
    gap: spacing.sm,
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
});
