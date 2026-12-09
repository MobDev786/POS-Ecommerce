import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { AppText, Icon } from '../../../components/ui';
import { colors, radii, shadows, spacing } from '../../../theme';

export type LocatingOverlayProps = { label: string };

/**
 * Shown over the address form while the phone finds where it is: a pin with
 * rings rippling out from it. The backdrop is light, so the form stays
 * readable underneath, and it takes the touches, so nothing is typed into a
 * field that the found address is about to fill.
 */
function LocatingOverlayBase({ label }: LocatingOverlayProps) {
  const ripple = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loops = [
      Animated.loop(
        Animated.timing(ripple, { toValue: 1, duration: 1400, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(bob, { toValue: 1, duration: 500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(bob, { toValue: 0, duration: 500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ),
    ];
    loops.forEach(loop => loop.start());
    return () => loops.forEach(loop => loop.stop());
  }, [ripple, bob]);

  const ring = (delay: number) => {
    const progress = Animated.modulo(Animated.add(ripple, delay), 1);
    return {
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0] }),
      transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.6] }) }],
    };
  };

  return (
    <View
      style={styles.backdrop}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite">
      <View style={styles.card}>
        <View style={styles.stage}>
          <Animated.View style={[styles.ring, ring(0)]} />
          <Animated.View style={[styles.ring, ring(0.5)]} />
          <Animated.View
            style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }}>
            <Icon name="pin" size={34} color={colors.primary} filled />
          </Animated.View>
        </View>
        <AppText variant="bodyStrong" align="center">
          {label}
        </AppText>
      </View>
    </View>
  );
}

const STAGE = 96;

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  card: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xxl,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  stage: { width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    width: STAGE,
    height: STAGE,
    borderRadius: STAGE / 2,
    backgroundColor: colors.primary,
  },
});

export const LocatingOverlay = memo(LocatingOverlayBase);
