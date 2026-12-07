import React, { memo } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { AppText, Dot, Icon } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import { TABLE_WELCOME, waiterCopy } from '../tableWelcome';
import { TableDisc } from './TableDisc';

/** Lucide (ISC) line glyphs the web's welcome uses, on their 24 grid. */
const GLYPHS = {
  conciergeBell: [
    'M3 20a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1Z',
    'M20 16a8 8 0 1 0-16 0',
    'M12 4v4',
    'M10 4h4',
  ],
  utensilsCrossed: [
    'm16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8',
    'M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7',
    'm2.1 21.8 6.4-6.3',
    'm19 5-7 7',
  ],
} as const;

function Glyph({ name, size, color }: { name: keyof typeof GLYPHS; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {GLYPHS[name].map(d => (
        <Path key={d} d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

export type TableChoiceSheetProps = {
  visible: boolean;
  tableId: number;
  restaurantName: string;
  isCalling: boolean;
  isOnTheWay: boolean;
  secondsLeft: number;
  error: string | null;
  /** What the scan did to an existing basket, if anything. */
  notice?: string | null;
  onCallWaiter: () => void;
  onSelfCheckout: () => void;
  onClose: () => void;
};

const CARD_MAX = 420;

/**
 * The welcome a table link opens with, as on the web: a navy header that
 * names the table and the restaurant, then two discs — call a waiter, or
 * view the menu and order from the phone. After a waiter call the waiter
 * disc says help is coming and holds through the cooldown.
 */
function TableChoiceSheetBase({
  visible,
  tableId,
  restaurantName,
  isCalling,
  isOnTheWay,
  secondsLeft,
  error,
  notice,
  onCallWaiter,
  onSelfCheckout,
  onClose,
}: TableChoiceSheetProps) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - spacing.lg * 2, CARD_MAX);
  const discSize = Math.floor((cardWidth - spacing.lg * 2 - spacing.md) / 2) - 24;
  const waiter = waiterCopy({ tableId, isCalling, isOnTheWay, secondsLeft, error });

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.card, { width: cardWidth }]}>
          <View style={styles.header}>
            <Svg style={StyleSheet.absoluteFill}>
              <Defs>
                <LinearGradient id="tableHeader" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={colors.primaryMuted} />
                  <Stop offset="1" stopColor={colors.primaryDark} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#tableHeader)" />
            </Svg>
            <AppText style={styles.watermark} numberOfLines={1} accessible={false}>
              {tableId}
            </AppText>

            <View style={styles.headerTop}>
              <View style={styles.pill}>
                <Dot size={8} color="#3BC45A" />
                <AppText variant="label" color="textInverse" style={styles.pillText}>
                  {TABLE_WELCOME.pill(tableId)}
                </AppText>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Icon name="close" size={20} color={colors.textInverse} />
              </Pressable>
            </View>

            <AppText variant="h2" color="textInverse" style={styles.title}>
              {TABLE_WELCOME.title}
            </AppText>
            <View style={styles.store}>
              <Icon name="store" size={16} color="rgba(255,255,255,0.8)" />
              <AppText variant="captionStrong" style={styles.storeName} numberOfLines={1}>
                {restaurantName}
              </AppText>
            </View>
          </View>

          <AppText variant="label" color="textMuted" style={styles.question}>
            {TABLE_WELCOME.question}
          </AppText>

          {notice ? (
            <AppText variant="caption" color="textMuted" align="center" style={styles.notice}>
              {notice}
            </AppText>
          ) : null}

          <View style={styles.choices}>
            <View style={styles.choice}>
              <TableDisc
                tone="copper"
                size={discSize}
                ringText={TABLE_WELCOME.waiterRing}
                accessibilityLabel={waiter.title}
                disabled={waiter.disabled}
                loading={isCalling}
                onPress={onCallWaiter}
              >
                {isOnTheWay ? (
                  <Icon name="check" size={discSize * 0.22} color="#3B1F0E" />
                ) : (
                  <Glyph name="conciergeBell" size={discSize * 0.24} color="#3B1F0E" />
                )}
                <AppText variant="caption" style={styles.copperLabel}>
                  {isOnTheWay ? `${secondsLeft}s` : `Table ${tableId}`}
                </AppText>
              </TableDisc>
              <AppText variant="bodyStrong" align="center">
                {waiter.title}
              </AppText>
              <AppText variant="caption" color={waiter.isError ? 'danger' : 'textMuted'} align="center">
                {waiter.subtitle}
              </AppText>
            </View>

            <View style={styles.choice}>
              <TableDisc
                tone="ocean"
                size={discSize}
                ringText={TABLE_WELCOME.menuRing}
                accessibilityLabel={TABLE_WELCOME.menuTitle}
                onPress={onSelfCheckout}
              >
                <Glyph name="utensilsCrossed" size={discSize * 0.24} color={colors.textInverse} />
                <AppText variant="captionStrong" color="textInverse">
                  {TABLE_WELCOME.menuLabel}
                </AppText>
              </TableDisc>
              <AppText variant="bodyStrong" align="center">
                {TABLE_WELCOME.menuTitle}
              </AppText>
              <AppText variant="caption" color="textMuted" align="center">
                {TABLE_WELCOME.menuSubtitle}
              </AppText>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    padding: spacing.md,
    paddingBottom: spacing.lg,
  },
  header: {
    borderRadius: 22,
    overflow: 'hidden',
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  watermark: {
    position: 'absolute',
    right: -6,
    bottom: -34,
    fontFamily: 'Nunito-Black',
    fontSize: 130,
    lineHeight: 150,
    color: 'rgba(255,255,255,0.07)',
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  pillText: { letterSpacing: 1.2 },
  title: { marginTop: spacing.md },
  store: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  storeName: { color: 'rgba(255,255,255,0.85)', flexShrink: 1 },
  question: { letterSpacing: 1.6, marginTop: spacing.lg, marginHorizontal: spacing.sm },
  notice: { marginTop: spacing.sm },
  choices: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  choice: { flex: 1, alignItems: 'center', gap: 4 },
  copperLabel: { color: '#3B1F0E' },
});

export const TableChoiceSheet = memo(TableChoiceSheetBase);
