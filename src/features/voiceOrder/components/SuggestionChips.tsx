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
  /** On the white order card, or on the navy panel where he listens. */
  onNavy?: boolean;
};

/** "Did you mean…?": menu items close to what was said, each added with a tap. */
export function SuggestionChips({ items, u, onPick, onNavy = false }: Props) {
  return (
    <View style={[styles.wrap, { gap: 8 * u }]}>
      <AppText style={[styles.title, onNavy && styles.titleOnNavy, { fontSize: 14 * u }]} accessibilityRole="header">
        {t('app.voiceOrder.didYouMean')}
      </AppText>
      <View style={[styles.chips, onNavy && styles.chipsCentred, { gap: 8 * u }]}>
        {items.map(item => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={t('app.voiceOrder.addOne', { item: item.name })}
            onPress={() => onPick(item.key)}
            style={({ pressed }) => [
              styles.chip,
              { minHeight: 40 * u, borderRadius: 20 * u, paddingHorizontal: 14 * u, gap: 6 * u },
              pressed && styles.dim,
            ]}>
            <Icon name="plus" size={12 * u} color={voiceColors.navy} />
            <AppText style={[styles.name, { fontSize: 14 * u }]} numberOfLines={1}>
              {item.name}
            </AppText>
            <AppText style={[styles.price, { fontSize: 13 * u }]}>{formatPrice(item.unitPrice)}</AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch' },
  title: { fontFamily: fontFamilies.bold, color: voiceColors.textMuted },
  titleOnNavy: { color: voiceColors.textOnNavyMuted, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chipsCentred: { justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: voiceColors.peach, maxWidth: '100%' },
  name: { fontFamily: fontFamilies.bold, color: voiceColors.navy, flexShrink: 1 },
  price: { fontFamily: fontFamilies.medium, color: voiceColors.textMuted },
  dim: { opacity: 0.6 },
});
