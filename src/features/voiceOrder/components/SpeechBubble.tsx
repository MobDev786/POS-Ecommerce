import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '../../../components/ui';
import { shadows } from '../../../theme';
import { fontFamilies } from '../../../theme/typography';
import { voiceColors } from './voiceStyle';

type Props = { text: string; size: 'large' | 'small'; u: number; reduceMotion: boolean };

const POP_MS = 450;

/** What the waiter says: a white bubble with a tail, popping in when it changes. */
export function SpeechBubble({ text, size, u, reduceMotion }: Props) {
  const pop = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      pop.value = 1;
      return;
    }
    pop.value = 0;
    pop.value = withTiming(1, { duration: POP_MS, easing: Easing.out(Easing.back(2.2)) });
  }, [pop, text, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 3),
    transform: [{ translateY: 14 * u * (1 - pop.value) }, { scale: 0.5 + 0.5 * pop.value }],
  }));

  const large = size === 'large';
  const fontSize = (large ? 22 : 16) * u;
  return (
    <Animated.View style={[styles.wrap, style]} accessibilityLiveRegion="polite">
      <View
        style={[
          styles.bubble,
          {
            borderRadius: (large ? 18 : 16) * u,
            paddingHorizontal: (large ? 16 : 14) * u,
            paddingVertical: 6 * u,
            minHeight: (large ? 50 : 36) * u,
          },
        ]}>
        <AppText style={[styles.text, { fontSize, lineHeight: fontSize * 1.25 }]} numberOfLines={2}>
          {text}
        </AppText>
      </View>
      <Svg width={28 * u} height={14 * u} viewBox="0 0 28 14" style={styles.tail}>
        <Path d="M0 0h28c-8 1-11 13-14 13S6 1 0 0Z" fill={voiceColors.white} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', ...shadows.card },
  bubble: { backgroundColor: voiceColors.white, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: fontFamilies.extrabold, color: voiceColors.navy, textAlign: 'center' },
  tail: { marginTop: -1 },
});
