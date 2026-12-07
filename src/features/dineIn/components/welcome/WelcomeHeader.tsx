import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Icon } from '../../../../components/ui';
import { fontFamilies } from '../../../../theme/typography';
import { EASE, keyframes, phase, useLoop, WELCOME } from './motion';

export type WelcomeHeaderProps = {
  tableLabel: string;
  title: string;
  restaurantName: string;
  closeLabel: string;
  closeDisabled: boolean;
  onClose: () => void;
  /** The sheet's entrance clock (ms), for the staggered title and name. */
  clock: SharedValue<number>;
  motion: boolean;
};

const BLOB = 220;

/** Rises into place on the shared entrance clock, as the web's staggered fade-up. */
function useRise(clock: SharedValue<number>, delay: number) {
  return useAnimatedStyle(() => {
    const p = EASE.out(phase(clock.value, delay, 550));
    return { opacity: p, transform: [{ translateY: 14 * (1 - p) }] };
  });
}

/**
 * The navy card at the top of the welcome: the table pill with its live dot,
 * the close button, the greeting and the restaurant, over two slow blobs, a
 * passing sheen and the table number as a watermark.
 */
function WelcomeHeaderBase({
  tableLabel,
  title,
  restaurantName,
  closeLabel,
  closeDisabled,
  onClose,
  clock,
  motion,
}: WelcomeHeaderProps) {
  const width = useSharedValue(0);
  const turn = useSharedValue(0);

  const pulse = useLoop(1800, { enabled: motion });
  const sheen = useLoop(5500, { enabled: motion, delay: 1000 });
  const blobA = useLoop(5000, { enabled: motion, reverse: true, easing: EASE.inOut });
  const blobB = useLoop(5000, {
    enabled: motion,
    reverse: true,
    startAtEnd: true,
    easing: EASE.inOut,
  });

  const titleStyle = useRise(clock, 80);
  const nameStyle = useRise(clock, 140);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: motion ? 1 - pulse.value : 0,
    transform: [{ scale: 1 + (7 * 2 * pulse.value) / 8 }],
  }));
  const sheenStyle = useAnimatedStyle(() => {
    const band = width.value * 0.35;
    return {
      opacity: motion ? 1 : 0,
      transform: [
        {
          translateX: keyframes(
            sheen.value,
            [0, 0.55, 1],
            [-band * 1.6, width.value + band * 0.6, width.value + band * 0.6],
            EASE.inOut,
          ),
        },
        { skewX: '-18deg' },
      ],
    };
  });
  const blobAStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -14 * blobA.value },
      { translateY: 10 * blobA.value },
      { scale: 1 + 0.08 * blobA.value },
    ],
  }));
  const blobBStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -14 * blobB.value },
      { translateY: 10 * blobB.value },
      { scale: 1 + 0.08 * blobB.value },
    ],
  }));
  const closeStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <View
      style={styles.card}
      onLayout={event => {
        width.value = event.nativeEvent.layout.width;
      }}
    >
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="welcomeHeader" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#0a4566" />
            <Stop offset="0.5" stopColor={WELCOME.ink} />
            <Stop offset="1" stopColor="#021f30" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#welcomeHeader)" />
      </Svg>

      {/* Soft-edged radial blobs stand in for the web's blurred ones. */}
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[styles.blobTopRight, blobAStyle]}
      >
        <Blob id="blobCherry" color={WELCOME.cherry} opacity={0.35} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[styles.blobBottomLeft, blobBStyle]}
      >
        <Blob id="blobSaffron" color={WELCOME.saffron} opacity={0.2} />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[styles.sheen, sheenStyle]}
      >
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="welcomeSheen" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#fff" stopOpacity={0} />
              <Stop offset="0.5" stopColor="#fff" stopOpacity={0.1} />
              <Stop offset="1" stopColor="#fff" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#welcomeSheen)" />
        </Svg>
      </Animated.View>

      <Text style={styles.watermark} numberOfLines={1} accessible={false}>
        {tableLabel.replace(/\D/g, '')}
      </Text>

      <View style={styles.top}>
        <View style={styles.pill}>
          <View style={styles.dotSlot}>
            <Animated.View renderToHardwareTextureAndroid style={[styles.dotPulse, pulseStyle]} />
            <View style={styles.dot} />
          </View>
          <Text style={styles.pillText}>{tableLabel.toUpperCase()}</Text>
        </View>
        <Pressable
          onPress={onClose}
          disabled={closeDisabled}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          accessibilityState={{ disabled: closeDisabled }}
          onPressIn={() => {
            turn.value = motion ? withTiming(90, { duration: 200, easing: EASE.out }) : 0;
          }}
          onPressOut={() => {
            turn.value = motion ? withTiming(0, { duration: 200, easing: EASE.out }) : 0;
          }}
          style={styles.close}
        >
          <Animated.View style={closeStyle}>
            <Icon name="close" size={18} color={WELCOME.butter} />
          </Animated.View>
        </Pressable>
      </View>

      <Animated.Text style={[styles.title, titleStyle]} accessibilityRole="header">
        {title}
      </Animated.Text>
      {restaurantName ? (
        <Animated.View style={[styles.store, nameStyle]}>
          <Icon name="store" size={14} color="rgba(247,248,250,0.65)" />
          <Text style={styles.storeName} numberOfLines={1}>
            {restaurantName}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

function Blob({ id, color, opacity }: { id: string; color: string; opacity: number }) {
  return (
    <Svg width={BLOB} height={BLOB}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.55" stopColor={color} stopOpacity={opacity * 0.55} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={BLOB / 2} cy={BLOB / 2} r={BLOB / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 22,
    gap: 6,
  },
  blobTopRight: { position: 'absolute', top: -90, right: -70 },
  blobBottomLeft: { position: 'absolute', bottom: -120, left: -80 },
  sheen: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    left: 0,
    width: '35%',
  },
  watermark: {
    position: 'absolute',
    right: -4,
    bottom: -38,
    fontFamily: fontFamilies.black,
    fontSize: 128,
    lineHeight: 150,
    color: 'rgba(255,255,255,0.06)',
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(252,215,177,0.3)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  dotSlot: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: WELCOME.basil },
  /** Grows from the dot out to 7 pt round it, fading. */
  dotPulse: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(47,158,68,0.6)',
  },
  pillText: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 11.5,
    letterSpacing: 1.6,
    color: WELCOME.saffron,
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  title: {
    marginTop: 14,
    fontFamily: fontFamilies.semibold,
    fontSize: 26,
    lineHeight: 32,
    color: WELCOME.white,
  },
  store: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  storeName: {
    flexShrink: 1,
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
    color: 'rgba(247,248,250,0.65)',
  },
});

export const WelcomeHeader = memo(WelcomeHeaderBase);
