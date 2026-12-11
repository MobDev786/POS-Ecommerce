import React, { type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../theme';
import { t } from '../../i18n/setup';
import { IconButton } from './IconButton';
import { Skeleton } from './Skeleton';
import { fillCount } from './skeletonFillCount';

/**
 * Placeholders shaped like the app's real cards, so a loading page already
 * looks like the page it is about to become, plus `SkeletonFill`, which
 * repeats one of them down the whole screen instead of stopping halfway.
 */

/** A way out while the page loads: a back arrow on the left, or a close on the right. */
export type SkeletonExit = {
  onPress: () => void;
  icon?: 'arrowLeft' | 'close';
  /** From the top of the screen, for pages drawn under the status bar. */
  top?: number;
};

/**
 * The loading area of a screen: one "Loading…" for screen readers instead of
 * a run of empty boxes. Takes the space it is given and clips whatever runs
 * past the bottom edge. `exit` keeps a working back or close button over the
 * top, for screens whose own one only comes with the content.
 */
export function SkeletonScreen({
  children,
  style,
  exit,
  fill = true,
}: {
  children: ReactNode;
  style?: ViewStyle;
  exit?: SkeletonExit;
  /** Off inside a scrolling list, where there is no screen height to fill. */
  fill?: boolean;
}) {
  const close = exit?.icon === 'close';
  return (
    <View style={fill ? styles.screen : undefined}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('orders.loading')}
        accessibilityState={{ busy: true }}
        style={[fill && styles.flex, style]}>
        {children}
      </View>
      {exit ? (
        <View style={[styles.exit, close && styles.exitRight, { top: exit.top ?? SCREEN_GUTTER }]}>
          <IconButton
            name={exit.icon ?? 'arrowLeft'}
            accessibilityLabel={close ? t('checkout.close') : t('reservationPage.goBack')}
            onPress={exit.onPress}
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Enough copies of one placeholder to reach the bottom of the screen, whatever
 * its height; extra rows are clipped by the screen, not left out. With
 * `columns`, copies sit side by side in rows, like a grid.
 */
export function SkeletonFill({
  itemHeight,
  gap = spacing.md,
  columns = 1,
  renderItem,
  style,
}: {
  itemHeight: number;
  gap?: number;
  columns?: number;
  renderItem: (index: number) => ReactNode;
  style?: ViewStyle;
}) {
  const { height } = useWindowDimensions();
  const rows = fillCount(height, itemHeight, gap);

  return (
    <View style={[{ gap }, style]}>
      {Array.from({ length: rows }, (_, row) =>
        columns === 1 ? (
          <React.Fragment key={row}>{renderItem(row)}</React.Fragment>
        ) : (
          <View key={row} style={[styles.gridRow, { gap }]}>
            {Array.from({ length: columns }, (__, column) => (
              <View key={column} style={styles.flex}>
                {renderItem(row * columns + column)}
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

/** Lines of text, the last one shorter, as a paragraph ends. */
export function SkeletonLines({
  widths = ['90%', '60%'],
  height = 12,
  gap = spacing.sm,
}: {
  widths?: readonly (`${number}%` | number)[];
  height?: number;
  gap?: number;
}) {
  return (
    <View style={{ gap }}>
      {widths.map((width, index) => (
        <Skeleton key={index} width={width} height={height} />
      ))}
    </View>
  );
}

/** A heading block: small eyebrow, big title, a line of intro. */
export function SkeletonHeading({ intro = true }: { intro?: boolean }) {
  return (
    <View style={styles.heading}>
      <Skeleton width="30%" height={12} />
      <Skeleton width="65%" height={30} radius={radii.md} />
      {intro ? <Skeleton width="85%" height={14} /> : null}
    </View>
  );
}

/** Varied widths so a list of placeholders doesn't look stamped out. */
const TITLE_WIDTHS = ['70%', '55%', '80%', '62%'] as const;
const pick = (index: number) => TITLE_WIDTHS[index % TITLE_WIDTHS.length];

/** MerchantCard: a photo across the top, the name, then its facts. */
export const STORE_CARD_HEIGHT = 250;
export function SkeletonStoreCard({ index = 0 }: { index?: number }) {
  return (
    <View style={[styles.card, styles.storeCard]}>
      <Skeleton height={132} radius={0} />
      <View style={styles.cardBody}>
        <Skeleton width={pick(index)} height={18} />
        <Skeleton width="45%" height={12} />
        <View style={styles.dashed} />
        <View style={styles.factRow}>
          <Skeleton width="28%" height={12} />
          <Skeleton width="22%" height={12} />
          <Skeleton width="25%" height={12} />
        </View>
      </View>
    </View>
  );
}

/** GroceryTile: a square-ish photo, a name and a price, half the width. */
export const TILE_HEIGHT = 228;
export function SkeletonTile({ index = 0 }: { index?: number }) {
  return (
    <View style={[styles.card, styles.tile]}>
      <Skeleton height={132} radius={0} />
      <View style={styles.tileBody}>
        <Skeleton width={pick(index)} height={14} />
        <Skeleton width="45%" height={12} />
        <Skeleton width="35%" height={16} />
      </View>
    </View>
  );
}

/** MenuItemRow: name, description and price beside a square photo. */
export const MENU_ROW_HEIGHT = 111;
export function SkeletonMenuRow({ index = 0 }: { index?: number }) {
  return (
    <View style={[styles.outlined, styles.row]}>
      <View style={styles.rowCopy}>
        <Skeleton width={pick(index)} height={16} />
        <Skeleton width="92%" height={11} />
        <Skeleton width="60%" height={11} />
        <Skeleton width={64} height={16} style={styles.price} />
      </View>
      <Skeleton width={84} height={84} radius={radii.md} />
    </View>
  );
}

/** A logo beside a name and a line or two (brands, a brand's locations). */
export function SkeletonLogoRow({ index = 0, logo = 68, lines = 1 }: { index?: number; logo?: number; lines?: number }) {
  return (
    <View style={[styles.card, styles.row, styles.centred]}>
      <Skeleton width={logo} height={logo} radius={radii.md} />
      <View style={styles.rowCopy}>
        <Skeleton width={pick(index)} height={16} />
        {Array.from({ length: lines }, (_, line) => (
          <Skeleton key={line} width={line === 0 ? '50%' : '70%'} height={12} />
        ))}
      </View>
    </View>
  );
}
export const logoRowHeight = (logo = 68) => logo + spacing.md * 2;

/** An order in My orders: number, date and items, the total, then its status. */
export const ORDER_CARD_HEIGHT = 136;
export function SkeletonOrderCard({ index = 0 }: { index?: number }) {
  return (
    <View style={[styles.card, styles.orderCard]}>
      <View style={styles.orderTop}>
        <View style={styles.rowCopy}>
          <Skeleton width={pick(index)} height={16} />
          <Skeleton width="40%" height={11} />
          <Skeleton width="75%" height={11} />
        </View>
        <Skeleton width={58} height={18} />
      </View>
      <View style={styles.orderFooter}>
        <Skeleton width={96} height={24} radius={radii.pill} />
        <Skeleton width={64} height={28} radius={radii.pill} />
      </View>
    </View>
  );
}

/** A choice in a product's option group: a radio, its name, its price. */
export const OPTION_ROW_HEIGHT = 52;
export function SkeletonOptionRow({ index = 0 }: { index?: number }) {
  return (
    <View style={[styles.outlined, styles.optionRow]}>
      <Skeleton width={22} height={22} radius={radii.pill} />
      <Skeleton width={pick(index)} height={14} style={styles.optionName} />
      <Skeleton width={44} height={14} />
    </View>
  );
}

/**
 * A row of pill chips, as a filter bar or section tabs. The numbers are
 * relative widths: the chips share the row, so the last one never runs off
 * the edge whatever the screen width.
 */
export function SkeletonChips({ widths = [3, 4, 3.5, 4.5] }: { widths?: readonly number[] }) {
  return (
    <View style={styles.chips}>
      {widths.map((weight, index) => (
        <Skeleton key={index} height={36} radius={radii.pill} style={{ flex: weight }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  exit: { position: 'absolute', left: SCREEN_GUTTER },
  exitRight: { left: undefined, right: SCREEN_GUTTER },
  flex: { flex: 1 },
  gridRow: { flexDirection: 'row' },
  heading: { gap: spacing.sm },

  card: { ...surfaces.card, overflow: 'hidden' },
  outlined: { ...surfaces.outlined },
  storeCard: { height: STORE_CARD_HEIGHT },
  cardBody: { padding: spacing.md, gap: spacing.sm },
  dashed: {
    marginVertical: spacing.xs,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  factRow: { flexDirection: 'row', gap: spacing.md },

  tile: { height: TILE_HEIGHT },
  tileBody: { padding: spacing.md, gap: spacing.sm },

  row: { flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  centred: { alignItems: 'center', gap: spacing.lg },
  rowCopy: { flex: 1, gap: spacing.sm, justifyContent: 'center' },
  price: { marginTop: spacing.xs },

  orderCard: { height: ORDER_CARD_HEIGHT, padding: spacing.lg, justifyContent: 'space-between' },
  orderTop: { flexDirection: 'row', gap: spacing.md },
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },

  optionRow: {
    height: OPTION_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  optionName: { flexShrink: 1 },

  chips: { flexDirection: 'row', gap: spacing.sm },
});
