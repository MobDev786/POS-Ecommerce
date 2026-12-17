import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';

import { voiceColors } from './voiceStyle';

const BARS = 33;
const BAR_WIDTH = 4;
const GAP = 9;
const IDLE_HEIGHT = 6;

/** Each bar's full height: tallest in the middle, a little uneven, as in the design. */
const PEAKS = Array.from({ length: BARS }, (_, i) => {
  const bell = Math.exp(-(((i - 16) / 10) ** 2));
  const jitter = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  return Math.max(10, Math.round(60 * bell * (0.55 + 0.45 * jitter)));
});

type Props = {
  /** Design units to points. */
  u: number;
  /** Loudness 0..1 while listening; the bars rest when it is 0. */
  level: SharedValue<number>;
  active: boolean;
  reduceMotion: boolean;
};

function Bar({ index, u, level, time, active }: { index: number; u: number; level: SharedValue<number>; time: SharedValue<number>; active: boolean }) {
  const peak = PEAKS[index];
  const style = useAnimatedStyle(() => {
    if (!active) {
      return { height: IDLE_HEIGHT * u };
    }
    const t = time.value;
    const rest = Math.min(1, IDLE_HEIGHT / peak);
    const wobble = Math.max(0.05, 0.5 + 0.3 * Math.sin(t * 9.1 + index * 0.8) + 0.2 * Math.sin(t * 15.7 - index * 1.7));
    return { height: peak * u * (rest + (1 - rest) * level.value * wobble) };
  });
  const color = !active ? voiceColors.textMuted : index > 9 && index < 23 ? voiceColors.orange : voiceColors.peachDeep;
  return (
    <Animated.View
      style={[{ width: BAR_WIDTH * u, borderRadius: (BAR_WIDTH * u) / 2, backgroundColor: color }, style]}
    />
  );
}

/** The voice wave: 33 rounded bars that move with the customer's voice. */
function VoiceWaveBase({ u, level, active, reduceMotion }: Props) {
  const time = useSharedValue(0);
  useFrameCallback(frame => {
    time.value = (frame.timeSinceFirstFrame ?? 0) / 1000;
  }, active && !reduceMotion);

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.row, { gap: (GAP - BAR_WIDTH) * u, height: 64 * u }]}>
      {PEAKS.map((_, i) => (
        <Bar key={i} index={i} u={u} level={level} time={time} active={active} />
      ))}
    </View>
  );
}

export const VoiceWave = memo(VoiceWaveBase);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
