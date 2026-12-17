import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { AppText, Icon } from '../../../components/ui';
import { fontFamilies } from '../../../theme/typography';
import { t } from '../../../i18n/setup';
import { formatPrice } from '../../../utils/format';
import { orderTotal } from '../voiceOrderReducer';
import type { VoiceItem } from '../voiceOrderTypes';
import { MicGlyph } from './MicGlyph';
import { SuggestionChips } from './SuggestionChips';
import { voiceColors } from './voiceStyle';

type Props = {
  items: VoiceItem[];
  u: number;
  bottomInset: number;
  reduceMotion: boolean;
  onQuantity: (key: string, delta: number) => void;
  /** Takes the whole item off the order. */
  onRemove: (key: string) => void;
  onAddMore: () => void;
  onAddToCart: () => void;
  /** Adding to the basket (loading recipes): the button waits. */
  busy?: boolean;
  /** "Did you mean…?" after the last listen, and adding one of them. */
  suggestions?: readonly VoiceItem[];
  onPick?: (key: string) => void;
  /** The tallest the card may grow; past it the items and suggestions scroll inside it. */
  maxHeight?: number;
};

const ease = Easing.out(Easing.cubic);

function Stepper({ label, plus, disabled, onPress, u }: { label: string; plus: boolean; disabled: boolean; onPress: () => void; u: number }) {
  const size = 40 * u;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.step,
        { width: size, height: size, borderRadius: size / 2 },
        (pressed || disabled) && styles.dim,
      ]}>
      <Icon name={plus ? 'plus' : 'minus'} size={14 * u} color={voiceColors.navy} />
    </Pressable>
  );
}

function Row({
  item,
  index,
  u,
  reduceMotion,
  onQuantity,
  onRemove,
}: {
  item: VoiceItem;
  index: number;
  u: number;
  reduceMotion: boolean;
  onQuantity: Props['onQuantity'];
  onRemove: Props['onRemove'];
}) {
  const show = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) {
      show.value = withDelay(480 + index * 130, withTiming(1, { duration: 350, easing: ease }));
    }
  }, [show, index, reduceMotion]);
  const style = useAnimatedStyle(() => ({
    opacity: show.value,
    transform: [{ translateX: 28 * u * (1 - show.value) }],
  }));

  const detail = [item.note, formatPrice(item.unitPrice * item.quantity)].filter(Boolean).join(' · ');
  return (
    <Animated.View style={[styles.row, { minHeight: 56 * u }, style]}>
      <View style={styles.rowText}>
        <AppText style={[styles.name, { fontSize: 16 * u }]} numberOfLines={1}>
          {item.name}
        </AppText>
        <AppText style={[styles.detail, { fontSize: 14 * u }]} numberOfLines={1}>
          {detail}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('checkout.removeItem')}: ${item.name}`}
        hitSlop={6}
        onPress={() => onRemove(item.key)}
        style={({ pressed }) => [styles.remove, { width: 36 * u, height: 36 * u, marginRight: 6 * u }, pressed && styles.dim]}>
        <Icon name="trash" size={20 * u} color={voiceColors.textMuted} />
      </Pressable>
      <Stepper
        u={u}
        plus={false}
        label={t('app.voiceOrder.removeOne', { item: item.name })}
        disabled={item.quantity <= 0}
        onPress={() => onQuantity(item.key, -1)}
      />
      <AppText style={[styles.qty, { fontSize: 16 * u, width: 36 * u }]} accessibilityLiveRegion="polite">
        {item.quantity}
      </AppText>
      <Stepper
        u={u}
        plus
        label={t('app.voiceOrder.addOne', { item: item.name })}
        disabled={item.quantity >= 20}
        onPress={() => onQuantity(item.key, 1)}
      />
    </Animated.View>
  );
}

/** The waiter reads the order back: change quantities, add more, or add it to the cart. */
export function ReviewSheet({
  items,
  u,
  bottomInset,
  reduceMotion,
  onQuantity,
  onRemove,
  onAddMore,
  onAddToCart,
  busy = false,
  suggestions = [],
  onPick,
  maxHeight,
}: Props) {
  const rise = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) {
      rise.value = withTiming(1, { duration: 550, easing: ease });
    }
  }, [rise, reduceMotion]);
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: 360 * u * (1 - rise.value) }] }));

  const total = orderTotal(items);
  const empty = total === 0;
  return (
    <Animated.View
      style={[
        styles.sheet,
        { borderTopLeftRadius: 36 * u, borderTopRightRadius: 36 * u, paddingBottom: bottomInset + 16 * u, paddingTop: 18 * u, maxHeight },
        sheetStyle,
      ]}>
      {/* The part that gives way when the card would cover him: it scrolls instead. */}
      <ScrollView style={styles.list} bounces={false}>
        {items.map((item, i) => (
          <Row key={item.key} item={item} index={i} u={u} reduceMotion={reduceMotion} onQuantity={onQuantity} onRemove={onRemove} />
        ))}
        {suggestions.length > 0 && onPick ? (
          <View style={{ marginTop: 10 * u }}>
            <SuggestionChips items={suggestions} u={u} onPick={onPick} />
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.totalRow, { marginTop: 12 * u, marginBottom: 14 * u }]}>
        <AppText style={[styles.total, { fontSize: 18 * u }]}>{t('app.voiceOrder.total')}</AppText>
        <AppText style={[styles.total, { fontSize: 18 * u }]}>{formatPrice(total)}</AppText>
      </View>

      <View style={[styles.actions, { gap: 8 * u }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('app.voiceOrder.addMoreLabel')}
          onPress={onAddMore}
          style={({ pressed }) => [styles.more, { height: 56 * u, borderRadius: 16 * u, gap: 6 * u }, pressed && styles.dim]}>
          <MicGlyph size={20 * u} color={voiceColors.navy} strokeWidth={2.2} />
          <AppText style={[styles.moreText, { fontSize: 16 * u }]}>{t('app.voiceOrder.addMore')}</AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('app.voiceOrder.addToCart')}
          accessibilityState={{ disabled: empty || busy, busy }}
          disabled={empty || busy}
          onPress={onAddToCart}
          style={({ pressed }) => [styles.cart, { height: 56 * u, borderRadius: 16 * u }, (pressed || empty) && styles.dim]}>
          {busy ? (
            <ActivityIndicator color={voiceColors.white} />
          ) : (
            <AppText style={[styles.cartText, { fontSize: 16 * u }]}>{t('app.voiceOrder.addToCart')}</AppText>
          )}
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: voiceColors.white,
    paddingHorizontal: 24,
  },
  list: { flexGrow: 0, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowText: { flex: 1, paddingRight: 8 },
  remove: { alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fontFamilies.bold, color: voiceColors.navy },
  detail: { fontFamily: fontFamilies.medium, color: voiceColors.textMuted },
  step: { backgroundColor: voiceColors.peach, alignItems: 'center', justifyContent: 'center' },
  qty: { fontFamily: fontFamilies.extrabold, color: voiceColors.navy, textAlign: 'center' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  total: { fontFamily: fontFamilies.extrabold, color: voiceColors.navy },
  actions: { flexDirection: 'row' },
  more: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: voiceColors.peach },
  moreText: { fontFamily: fontFamilies.bold, color: voiceColors.navy },
  cart: { flex: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: voiceColors.navy },
  cartText: { fontFamily: fontFamilies.bold, color: voiceColors.white },
  dim: { opacity: 0.6 },
});
