import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '../../../components/ui';
import { shadows } from '../../../theme';
import { fontFamilies } from '../../../theme/typography';
import { t } from '../../../i18n/setup';
import type { VoiceItem } from '../voiceOrderTypes';
import { voiceColors } from './voiceStyle';

/** More than this and the rest show as "+N more": the table top is small. */
const SHOWN = 4;

function Chip({ quantity, label, u, reduceMotion }: { quantity: number; label: string; u: number; reduceMotion: boolean }) {
  const drop = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) {
      drop.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.back(2.2)) });
    }
  }, [drop, reduceMotion]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, drop.value * 3),
    transform: [{ translateY: -60 * u * (1 - drop.value) }, { scale: 0.5 + 0.5 * drop.value }],
  }));

  const h = 40 * u;
  return (
    <Animated.View style={[styles.chip, { height: h, borderRadius: h / 2, paddingRight: 14 * u, gap: 8 * u }, style]}>
      <View style={[styles.count, { width: 28 * u, height: 28 * u, borderRadius: 14 * u, marginLeft: 6 * u }]}>
        <AppText style={[styles.countText, { fontSize: 14 * u }]}>{quantity}</AppText>
      </View>
      <AppText style={[styles.label, { fontSize: 15 * u }]} numberOfLines={1}>
        {label}
      </AppText>
    </Animated.View>
  );
}

/** The waiter's notes on the table, one chip per item heard. */
export function NoteChips({ items, u, reduceMotion }: { items: VoiceItem[]; u: number; reduceMotion: boolean }) {
  const shown = items.slice(0, SHOWN);
  const rest = items.length - shown.length;
  return (
    <View style={[styles.row, { gap: 8 * u, paddingHorizontal: 12 * u }]} accessible={false}>
      {shown.map((item, i) => (
        <Chip
          // By dish and place, not item key: a note heard later ("no salt")
          // changes the key, and the chip shouldn't drop in a second time.
          key={`${item.name}-${i}`}
          quantity={item.quantity}
          label={item.note ? `${item.name}, ${item.note.toLowerCase()}` : item.name}
          u={u}
          reduceMotion={reduceMotion}
        />
      ))}
      {rest > 0 ? (
        <View style={[styles.chip, styles.more, { height: 40 * u, borderRadius: 20 * u, paddingHorizontal: 14 * u }]}>
          <AppText style={[styles.label, { fontSize: 15 * u }]}>{t('app.voiceOrder.moreNotes', { number: rest })}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: voiceColors.white,
    maxWidth: '100%',
    ...shadows.card,
  },
  more: { justifyContent: 'center' },
  count: { backgroundColor: voiceColors.navy, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: fontFamilies.extrabold, color: voiceColors.white },
  label: { fontFamily: fontFamilies.bold, color: voiceColors.navy, flexShrink: 1 },
});
