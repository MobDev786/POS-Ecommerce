import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { MicGlyph } from './MicGlyph';
import { voiceColors } from './voiceStyle';

type Props = {
  radius: number;
  label: string;
  onPress?: () => void;
  /** The soft ring that pulses out while the mic waits or listens. */
  ringing: boolean;
  reduceMotion: boolean;
  disabled?: boolean;
};

const RING_MS = 1400;

/** The orange mic: a pop when it appears, a ring that breathes out. */
export function MicButton({ radius, label, onPress, ringing, reduceMotion, disabled }: Props) {
  const appear = useSharedValue(reduceMotion ? 1 : 0.4);
  const ring = useSharedValue(0);

  useEffect(() => {
    if (!reduceMotion) {
      appear.value = withSpring(1, { damping: 9, stiffness: 160 });
    }
  }, [appear, reduceMotion]);

  useEffect(() => {
    if (ringing && !reduceMotion) {
      ring.value = 0;
      ring.value = withRepeat(withTiming(1, { duration: RING_MS, easing: Easing.out(Easing.cubic) }), -1, false);
    } else {
      cancelAnimation(ring);
      ring.value = 0;
    }
    return () => cancelAnimation(ring);
  }, [ring, ringing, reduceMotion]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringing ? 0.4 * (1 - ring.value) : 0,
    transform: [{ scale: 1 + 0.6 * ring.value }],
  }));
  const buttonStyle = useAnimatedStyle(() => ({ transform: [{ scale: appear.value }] }));

  const size = radius * 2;
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, { width: size, height: size, borderRadius: radius }, ringStyle]}
      />
      <Animated.View style={buttonStyle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          disabled={disabled}
          hitSlop={8}
          onPress={onPress}
          style={({ pressed }) => [
            styles.button,
            { width: size, height: size, borderRadius: radius },
            pressed && styles.pressed,
          ]}>
          <MicGlyph size={radius * 0.9} color={voiceColors.white} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', backgroundColor: voiceColors.orange },
  button: { backgroundColor: voiceColors.orange, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88 },
});
