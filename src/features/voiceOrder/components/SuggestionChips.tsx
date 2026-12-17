import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import { fontFamilies } from '../../../theme/typography';
import { formatPrice } from '../../../utils/format';
import type { VoiceItem } from '../voiceOrderTypes';
import { voiceColors } from './voiceStyle';

type Props = {
  items: readonly VoiceItem[];
  u: number;
  /** Adds the one tapped to the order. */
  onPick: (key: string) => void;
  /** "Not that one": takes one suggestion away. */
  onDismiss: (key: string) => void;
  /** Takes them all away. */
  onClear: () => void;
  /** On the white order card, or on the navy panel where he listens. */
  onNavy?: boolean;
};

/**
 * "Did you mean…?": menu items close to what was said, each added with a tap.
 * Each can be waved away with its ×, or all of them with Clear.
 */
export function SuggestionChips({ items, u, onPick, onDismiss, onClear, onNavy = false }: Props) {
  return (
    <View style={[styles.wrap, { gap: 8 * u }]}>
      <View style={[styles.head, onNavy && styles.headCentred, { minHeight: 32 * u }]}>
        <AppText
          style={[styles.title, onNavy && styles.titleOnNavy, { fontSize: 14 * u, paddingHorizontal: (onNavy ? 56 : 0) * u }]}
          accessibilityRole="header">
          {t('app.voiceOrder.didYouMean')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('app.voiceOrder.clearSuggestions')}
          hitSlop={10}
          onPress={onClear}
          style={({ pressed }) => [styles.clear, onNavy && styles.clearOnNavy, { paddingHorizontal: 4 * u }, pressed && styles.dim]}>
          <AppText style={[styles.clearText, { fontSize: 14 * u }]}>{t('app.checkout.clear')}</AppText>
        </Pressable>
      </View>
      <View style={[styles.chips, onNavy && styles.chipsCentred, { gap: 8 * u }]}>
        {items.map(item => (
          <View key={item.key} style={[styles.chip, { minHeight: 40 * u, borderRadius: 20 * u }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('app.voiceOrder.addOne', { item: item.name })}
              onPress={() => onPick(item.key)}
              style={({ pressed }) => [
                styles.add,
                { minHeight: 40 * u, paddingLeft: 14 * u, paddingRight: 4 * u, gap: 6 * u },
                pressed && styles.dim,
              ]}>
              <Icon name="plus" size={12 * u} color={voiceColors.navy} />
              <AppText style={[styles.name, { fontSize: 14 * u }]} numberOfLines={1}>
                {item.name}
              </AppText>
              <AppText style={[styles.price, { fontSize: 13 * u }]}>{formatPrice(item.unitPrice)}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('app.voiceOrder.dismissOne', { item: item.name })}
              hitSlop={{ top: 6, bottom: 6, right: 6 }}
              onPress={() => onDismiss(item.key)}
              style={({ pressed }) => [
                styles.dismiss,
                { width: 24 * u, height: 24 * u, borderRadius: 12 * u, marginLeft: 4 * u, marginRight: 8 * u },
                pressed && styles.dim,
              ]}>
              <Icon name="close" size={10 * u} color={voiceColors.navy} />
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headCentred: { justifyContent: 'center' },
  title: { fontFamily: fontFamilies.bold, color: voiceColors.textMuted, flexShrink: 1 },
  titleOnNavy: { color: voiceColors.textOnNavyMuted, textAlign: 'center' },
  clear: { justifyContent: 'center' },
  /** Off to the side, so the title stays centred over the chips. */
  clearOnNavy: { position: 'absolute', right: 0 },
  clearText: { fontFamily: fontFamilies.bold, color: voiceColors.orange },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chipsCentred: { justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: voiceColors.peach, maxWidth: '100%' },
  add: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  name: { fontFamily: fontFamilies.bold, color: voiceColors.navy, flexShrink: 1 },
  price: { fontFamily: fontFamilies.medium, color: voiceColors.textMuted },
  dismiss: { alignItems: 'center', justifyContent: 'center', backgroundColor: voiceColors.peachDeep },
  dim: { opacity: 0.6 },
});
