import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors, radii } from '../../../theme';
import { Halo, KRAFT, sceneStyles, span, Sparkle } from './sceneParts';
import { EASE, useLoop, useMotionAllowed } from '../../dineIn/components/welcome/motion';

/**
 * A shop's order being picked, in place of the kitchen: three products on a
 * shelf, each scanned (an orange line passes over it) and lifted into the
 * basket below, the basket giving a little as each lands; then a green tick.
 *
 * Runs on the UI thread and stops with reduce motion or in the background;
 * then the basket holds still, full and ticked.
 */

/** One round of picking, then it starts again. */
const PICK_CYCLE = 5600;
/** Where the story rests when nothing may move: everything in the basket. */
const PICK_STILL = 0.8;

const SHELF = { left: 14, top: 56, width: 132, height: 5 } as const;
const BASKET = { left: 48, top: 94, width: 64, height: 28 } as const;

/** Each product: its place on the shelf, its size, and its turn (scanned just before `from`). */
const PRODUCTS = [
  { kind: 'box', left: 26, width: 20, height: 22, dx: 28, from: 0.1, to: 0.24 },
  { kind: 'bottle', left: 70, width: 12, height: 30, dx: 4, from: 0.28, to: 0.42 },
  { kind: 'can', left: 110, width: 18, height: 20, dx: -18, from: 0.46, to: 0.6 },
] as const;
type Product = (typeof PRODUCTS)[number];
/** From the shelf down into the basket: the same drop for each. */
const DROP = 48;
const SCAN = 0.07;
const TICK = [0.64, 0.72] as const;
const LANDINGS = PRODUCTS.map(product => product.to);

export function PickingScene() {
  const moving = useMotionAllowed();
  const breath = useLoop(2400, { enabled: moving, reverse: true, easing: EASE.inOut });
  const clock = useLoop(PICK_CYCLE, { enabled: moving });
  const p = useDerivedValue(() => (moving ? clock.value : PICK_STILL));

  const sceneStyle = useAnimatedStyle(() => ({
    opacity: Math.min(span(p.value, 0, 0.05, EASE.out), 1 - span(p.value, 0.93, 1, EASE.linear)),
  }));
  const basketStyle = useAnimatedStyle(() => {
    let give = 0;
    for (const at of LANDINGS) give = Math.max(give, 1 - Math.abs(p.value - at) / 0.035);
    return { transform: [{ scaleY: 1 - 0.06 * give }, { scaleX: 1 + 0.03 * give }] };
  });
  const tickStyle = useAnimatedStyle(() => {
    const s = span(p.value, TICK[0], TICK[1], EASE.spring);
    return { opacity: Math.min(1, s * 2), transform: [{ scale: s }] };
  });
  const rippleStyle = useAnimatedStyle(() => {
    const r = span(p.value, TICK[0], TICK[0] + 0.18, EASE.out);
    return { opacity: r > 0 && r < 1 ? 0.55 * (1 - r) : 0, transform: [{ scale: 0.7 + 0.5 * r }] };
  });

  return (
    <>
      <Halo breath={breath} />
      <Animated.View style={[sceneStyles.ripple, rippleStyle]} />
      {/* Faded as one picture: on Android each layer would fade alone, showing the products through the basket. */}
      <Animated.View style={[StyleSheet.absoluteFill, sceneStyle]} needsOffscreenAlphaCompositing>
        <View style={styles.shelf}>
          <Svg width={SHELF.width} height={14} viewBox={`0 0 ${SHELF.width} 14`}>
            <Rect x={0} y={0} width={SHELF.width} height={SHELF.height} rx={2} fill={KRAFT.fold} />
            <Path d={`M12 5 V13 M${SHELF.width - 12} 5 V13`} stroke={KRAFT.crease} strokeWidth={3} strokeLinecap="round" />
          </Svg>
        </View>
        <View style={styles.basketShadow} />
        {PRODUCTS.map(product => (
          <PickedProduct key={product.kind} product={product} p={p} />
        ))}
        <Animated.View style={[styles.basket, basketStyle]}>
          <Svg width={BASKET.width} height={BASKET.height} viewBox={`0 0 ${BASKET.width} ${BASKET.height}`}>
            <Path d="M0 2 Q0 0 2 0 H62 Q64 0 64 2 L59 26 Q58.6 28 56.5 28 H7.5 Q5.4 28 5 26 Z" fill={colors.accent} />
            <Path d="M2 1 H62" stroke={colors.accentPressed} strokeWidth={2} strokeLinecap="round" />
            <Path
              d="M14 7 L15 22 M24 7 L24.5 22 M32 7 V22 M40 7 L39.5 22 M50 7 L49 22"
              stroke={colors.textInverse}
              strokeOpacity={0.45}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>
        <Animated.View style={[styles.tick, tickStyle]}>
          <Svg width={16} height={16} viewBox="0 0 16 16">
            <Path d="M3 8.5 L6.5 12 L13 4.5" stroke={colors.textInverse} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        </Animated.View>
        {SPARKLES.map(sparkle => (
          <Sparkle key={sparkle.left} {...sparkle} p={p} />
        ))}
      </Animated.View>
    </>
  );
}

/** One product: scanned on the shelf, then lifted in an arc down into the basket. */
function PickedProduct({ product, p }: { product: Product; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = span(p.value, product.from, product.to, EASE.inOut);
    const arc = Math.sin(Math.PI * t);
    return {
      transform: [
        { translateX: product.dx * t },
        { translateY: DROP * t - 24 * arc },
        { rotate: `${(product.dx >= 0 ? 10 : -10) * arc}deg` },
      ],
    };
  });
  const scanStyle = useAnimatedStyle(() => {
    const s = span(p.value, product.from - SCAN, product.from, EASE.inOut);
    return { opacity: s > 0 && s < 1 ? Math.sin(Math.PI * s) : 0, transform: [{ translateY: (product.height + 4) * s }] };
  });
  return (
    <>
      <Animated.View
        style={[styles.product, { left: product.left, top: SHELF.top - product.height, width: product.width, height: product.height }, style]}>
        <Svg width={product.width} height={product.height} viewBox={`0 0 ${product.width} ${product.height}`}>
          {product.kind === 'box' ? (
            <>
              <Rect x={0} y={0} width={20} height={22} rx={2.5} fill={colors.primary} />
              <Rect x={0} y={8} width={20} height={5} fill={colors.accentBright} />
              <Rect x={4} y={16} width={12} height={2} rx={1} fill={colors.textInverse} fillOpacity={0.5} />
            </>
          ) : product.kind === 'bottle' ? (
            <>
              <Rect x={4} y={0} width={4} height={5} rx={1} fill={colors.primary} />
              <Path d="M4 5 H8 L8 9 Q12 11 12 15 V28 Q12 30 10 30 H2 Q0 30 0 28 V15 Q0 11 4 9 Z" fill={colors.accentBright} />
              <Rect x={0} y={17} width={12} height={7} fill={colors.surface} />
            </>
          ) : (
            <>
              <Rect x={0} y={0} width={18} height={20} rx={3} fill={colors.accent} />
              <Rect x={0} y={6} width={18} height={8} fill={colors.surface} />
              <Rect x={4} y={9} width={10} height={2} rx={1} fill={colors.accent} />
            </>
          )}
        </Svg>
      </Animated.View>
      <Animated.View
        style={[styles.scan, { left: product.left - 4, top: SHELF.top - product.height - 2, width: product.width + 8 }, scanStyle]}
      />
    </>
  );
}

const SPARKLES = [
  { left: 22, top: 74, size: 12, at: 0.66 },
  { left: 128, top: 80, size: 11, at: 0.7 },
  { left: 36, top: 18, size: 12, at: 0.74 },
] as const;

const styles = StyleSheet.create({
  shelf: { position: 'absolute', left: SHELF.left, top: SHELF.top, width: SHELF.width, height: 14 },
  basketShadow: {
    position: 'absolute',
    left: BASKET.left + 6,
    top: BASKET.top + BASKET.height - 4,
    width: BASKET.width - 12,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    opacity: 0.16,
  },
  basket: { position: 'absolute', ...BASKET, transformOrigin: 'bottom' },
  product: { position: 'absolute' },
  scan: { position: 'absolute', height: 2, borderRadius: 1, backgroundColor: colors.accent },
  tick: {
    position: 'absolute',
    left: BASKET.left + BASKET.width - 12,
    top: BASKET.top - 22,
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    borderWidth: 3,
    borderColor: colors.surface,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
