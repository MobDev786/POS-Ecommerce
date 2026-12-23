import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  FadeIn,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { colors } from '../../../theme';
import { EASE, useLoop, useMotionAllowed } from '../../dineIn/components/welcome/motion';
import type { TableStage } from '../orderTracking';
import { Halo, sceneStyles, span, Sparkle, Wisp } from './sceneParts';

/**
 * A table order's live picture, one quiet story per stage, in the app's navy
 * and orange: nothing to pack and no rider, just the plate.
 *
 * - Preparing: the dish is plated: the main lands, a leaf of garnish
 *   floats down, dots of sauce pop on and a drizzle draws itself over it.
 * - Ready: a cloche comes down over the plate at the pass and the service
 *   bell rings twice.
 * - Served: the cloche lifts away, the dish steams and the cutlery slides
 *   in beside it; then it holds.
 *
 * With the OS's reduce-motion setting on, or the app in the background, the
 * finished picture holds still.
 */

const AnimatedPath = Animated.createAnimatedComponent(Path);

type Props = { stage: TableStage; label: string };

function DineInSceneBase({ stage, label }: Props) {
  return (
    <Animated.View
      key={stage}
      entering={FadeIn.duration(280)}
      style={sceneStyles.stage}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}>
      {stage === 'preparing' ? <PlatingScene /> : stage === 'ready' ? <PassScene /> : <ServedScene />}
    </Animated.View>
  );
}

export const DineInScene = memo(DineInSceneBase);

// ─── The plate and the dish ────────────────────────────────────────────────

/** The plate's centre on the counter; the dish sits on it. */
const PLATE = { cx: 80, cy: 95 } as const;
const MAIN = { width: 34, height: 18 } as const;
const DRIZZLE_LENGTH = 32;
const SAUCE_DOTS = [
  { x: 52, y: 96 },
  { x: 108, y: 96 },
  { x: 100, y: 100 },
] as const;

function Plate({ dx = 0 }: { dx?: number }) {
  return (
    <View style={[styles.plate, { left: PLATE.cx - 42 + dx }]}>
      <Svg width={84} height={22} viewBox="0 0 84 22">
        <Ellipse cx={42} cy={11} rx={40} ry={9} fill={colors.surface} stroke={colors.border} strokeWidth={1.2} />
        <Ellipse cx={42} cy={10.5} rx={27} ry={5.5} fill="none" stroke={colors.surfaceMuted} strokeWidth={2} />
      </Svg>
    </View>
  );
}

function MainShape() {
  return (
    <Svg width={MAIN.width} height={MAIN.height} viewBox="0 0 34 18">
      <Path d="M1 17 Q1 1 17 1 Q33 1 33 17 Z" fill={colors.accent} />
      <Path d="M8 12 Q9 6 15 4.5" stroke={colors.textInverse} strokeOpacity={0.35} strokeWidth={2.2} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

function LeafShape() {
  return (
    <Svg width={14} height={9} viewBox="0 0 14 9">
      <Path d="M1 8 Q7 -2 13 3 Q7 10 1 8 Z" fill={colors.success} />
    </Svg>
  );
}

const DRIZZLE_PATH = 'M5 9 Q11 4 17 8 T29 7';

/** The finished dish: main, garnish, sauce and drizzle, all in place. */
function Dish({ dx = 0 }: { dx?: number }) {
  return (
    <>
      <View style={[styles.main, { left: PLATE.cx - MAIN.width / 2 + dx }]}>
        <MainShape />
        <View style={styles.drizzle}>
          <Svg width={MAIN.width} height={MAIN.height} viewBox="0 0 34 18">
            <Path d={DRIZZLE_PATH} stroke={colors.primary} strokeWidth={2} strokeLinecap="round" fill="none" />
          </Svg>
        </View>
      </View>
      <View style={[styles.leaf, { left: PLATE.cx + 2 + dx }]}>
        <LeafShape />
      </View>
      {SAUCE_DOTS.map(dot => (
        <View key={dot.x} style={[styles.dot, { left: dot.x - 3 + dx, top: dot.y - 3 }]} />
      ))}
    </>
  );
}

/** The cloche: a navy dome with an orange knob, its rim on the plate. */
function ClocheShape({ gleam }: { gleam?: number }) {
  return (
    <Svg width={84} height={50} viewBox="0 0 84 50">
      <Circle cx={42} cy={6} r={5} fill={colors.accent} />
      <Path d="M4 46 Q4 9 42 9 Q80 9 80 46 Z" fill={colors.primary} />
      <Path
        d="M15 36 Q16 20 33 15"
        stroke={colors.textInverse}
        strokeOpacity={gleam ?? 0.25}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
      <Rect x={0} y={44} width={84} height={5} rx={2.5} fill={colors.primaryDark} />
    </Svg>
  );
}

/** Where the cloche sits when down: its rim on the plate. */
const CLOCHE_TOP = PLATE.cy - 46;

// ─── Preparing: plating ────────────────────────────────────────────────────

const PLATING_CYCLE = 5200;
/** Where the story rests when nothing may move: plated, steaming. */
const PLATING_STILL = 0.8;
const SAUCE_AT = [0.4, 0.45, 0.5] as const;

function PlatingScene() {
  const moving = useMotionAllowed();
  const breath = useLoop(2400, { enabled: moving, reverse: true, easing: EASE.inOut });
  const clock = useLoop(PLATING_CYCLE, { enabled: moving });
  const p = useDerivedValue(() => (moving ? clock.value : PLATING_STILL));
  const riseA = useLoop(1500, { enabled: moving });
  const riseB = useLoop(1500, { enabled: moving, delay: 750 });
  const heat = useDerivedValue(() => span(p.value, 0.66, 0.72, EASE.out) * (1 - span(p.value, 0.9, 0.96, EASE.linear)));

  // The food leaves as the loop ends; the plate stays.
  const foodStyle = useAnimatedStyle(() => ({ opacity: 1 - span(p.value, 0.93, 1, EASE.linear) }));

  const mainStyle = useAnimatedStyle(() => {
    const drop = span(p.value, 0.1, 0.2, EASE.spring);
    const squash = Math.max(0, 1 - Math.abs(p.value - 0.2) / 0.03);
    return {
      opacity: p.value < 0.1 ? 0 : 1,
      transform: [{ translateY: -60 * (1 - drop) }, { scaleY: 1 - 0.18 * squash }, { scaleX: 1 + 0.08 * squash }],
    };
  });

  const leafStyle = useAnimatedStyle(() => {
    const fall = span(p.value, 0.24, 0.38, EASE.out);
    return {
      opacity: p.value < 0.24 ? 0 : 1,
      transform: [
        { translateY: -54 * (1 - fall) },
        { translateX: 8 * Math.sin(fall * Math.PI * 2) * (1 - fall) },
        { rotate: `${200 * (1 - fall) - 12}deg` },
      ],
    };
  });

  const drizzleProps = useAnimatedProps(() => ({
    strokeDashoffset: DRIZZLE_LENGTH * (1 - span(p.value, 0.55, 0.68, EASE.inOut)),
  }));

  return (
    <>
      <Halo breath={breath} />
      <View style={sceneStyles.counter} />
      <Plate />
      <Animated.View style={[StyleSheet.absoluteFill, foodStyle]}>
        <Animated.View style={[styles.main, { left: PLATE.cx - MAIN.width / 2 }, mainStyle]}>
          <MainShape />
          <View style={styles.drizzle}>
            <Svg width={MAIN.width} height={MAIN.height} viewBox="0 0 34 18">
              <AnimatedPath
                d={DRIZZLE_PATH}
                stroke={colors.primary}
                strokeWidth={2}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${DRIZZLE_LENGTH} ${DRIZZLE_LENGTH}`}
                animatedProps={drizzleProps}
              />
            </Svg>
          </View>
        </Animated.View>
        <Animated.View style={[styles.leaf, { left: PLATE.cx + 2 }, leafStyle]}>
          <LeafShape />
        </Animated.View>
        {SAUCE_DOTS.map((dot, index) => (
          <SauceDot key={dot.x} x={dot.x} y={dot.y} at={SAUCE_AT[index]} p={p} />
        ))}
      </Animated.View>
      <Wisp x={72} top={56} rise={riseA} heat={heat} />
      <Wisp x={88} top={56} rise={riseB} heat={heat} />
      <Sparkle left={110} top={58} size={12} at={0.72} p={p} />
    </>
  );
}

function SauceDot({ x, y, at, p }: { x: number; y: number; at: number; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: span(p.value, at, at + 0.08, EASE.spring) }] }));
  return <Animated.View style={[styles.dot, { left: x - 3, top: y - 3 }, style]} />;
}

// ─── Ready: at the pass ────────────────────────────────────────────────────

const PASS_CYCLE = 4800;
/** Where the story rests when nothing may move: covered, the bell just rung. */
const PASS_STILL = 0.6;
/** The plate sits left of centre, to leave the bell room. */
const PASS_DX = -12;
const DINGS = [0.3, 0.52] as const;
const BELL = { left: 120, top: 84 } as const;

/** How hard the bell is being struck now (0..1): a quick tap at each ding. */
function strike(p: number): number {
  'worklet';
  let hit = 0;
  for (const at of DINGS) hit = Math.max(hit, Math.sin(Math.PI * span(p, at - 0.02, at + 0.04, EASE.linear)));
  return hit;
}

function PassScene() {
  const moving = useMotionAllowed();
  const breath = useLoop(2400, { enabled: moving, reverse: true, easing: EASE.inOut });
  const clock = useLoop(PASS_CYCLE, { enabled: moving });
  const p = useDerivedValue(() => (moving ? clock.value : PASS_STILL));

  const clocheStyle = useAnimatedStyle(() => {
    const down = span(p.value, 0.04, 0.18, EASE.spring);
    return {
      opacity: Math.min(1, down * 3) * (1 - span(p.value, 0.92, 1, EASE.linear)),
      transform: [{ translateY: -46 * (1 - down) }],
    };
  });
  const gleamStyle = useAnimatedStyle(() => ({
    opacity: Math.sin(Math.PI * span(p.value, 0.18, 0.3, EASE.inOut)),
  }));
  const buttonStyle = useAnimatedStyle(() => ({ transform: [{ translateY: 2.5 * strike(p.value) }] }));
  const bellStyle = useAnimatedStyle(() => {
    const hit = strike(p.value);
    return { transform: [{ scaleY: 1 - 0.07 * hit }, { scaleX: 1 + 0.04 * hit }] };
  });

  return (
    <>
      <Halo breath={breath} />
      <View style={sceneStyles.counter} />
      <Plate dx={PASS_DX} />
      <Dish dx={PASS_DX} />
      <Animated.View style={[styles.cloche, { left: PLATE.cx - 42 + PASS_DX }, clocheStyle]}>
        <ClocheShape />
        <Animated.View style={[StyleSheet.absoluteFill, gleamStyle]}>
          <ClocheShape gleam={0.6} />
        </Animated.View>
      </Animated.View>

      {DINGS.map(at => (
        <RingWave key={at} at={at} p={p} />
      ))}
      <Animated.View style={[styles.bellButton, buttonStyle]} />
      <Animated.View style={[styles.bell, bellStyle]}>
        <Svg width={28} height={20} viewBox="0 0 28 20">
          <Path d="M3 16 Q3 3 14 3 Q25 3 25 16 Z" fill={colors.accent} />
          <Path d="M8 12 Q9 7 13 6" stroke={colors.textInverse} strokeOpacity={0.4} strokeWidth={1.8} strokeLinecap="round" fill="none" />
          <Rect x={0} y={15} width={28} height={5} rx={2.5} fill={colors.primary} />
        </Svg>
      </Animated.View>
      <Sparkle left={140} top={60} size={11} at={0.32} p={p} />
    </>
  );
}

/** The bell's ring: two arcs over it, spreading and fading after a ding. */
function RingWave({ at, p }: { at: number; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = span(p.value, at, at + 0.2, EASE.out);
    return { opacity: t > 0 && t < 1 ? 0.8 * (1 - t) : 0, transform: [{ scale: 0.6 + 0.9 * t }] };
  });
  return (
    <Animated.View style={[styles.wave, style]}>
      <Svg width={44} height={22} viewBox="0 0 44 22">
        <Path d="M6 20 Q6 6 22 6 Q38 6 38 20" stroke={colors.accent} strokeWidth={2.2} strokeLinecap="round" fill="none" />
        <Path d="M1 20 Q1 1 22 1 Q43 1 43 20" stroke={colors.accentBright} strokeWidth={1.6} strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

// ─── Served: at the table ──────────────────────────────────────────────────

const SERVE_LENGTH = 2600;

function ServedScene() {
  const moving = useMotionAllowed();
  const breath = useLoop(2400, { enabled: moving, reverse: true, easing: EASE.inOut });
  const riseA = useLoop(1500, { enabled: moving });
  const riseB = useLoop(1500, { enabled: moving, delay: 750 });
  // Told once, then it holds: the order has arrived.
  const p = useSharedValue(moving ? 0 : 1);
  useEffect(() => {
    if (!moving) {
      p.value = 1;
      return undefined;
    }
    p.value = withTiming(1, { duration: SERVE_LENGTH, easing: EASE.linear });
    return () => cancelAnimation(p);
    // Only the first telling plays: a later change of motion setting just holds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const heat = useDerivedValue(() => span(p.value, 0.35, 0.55, EASE.out));

  const clocheStyle = useAnimatedStyle(() => {
    const lift = span(p.value, 0.1, 0.45, EASE.inOut);
    return {
      opacity: 1 - span(p.value, 0.3, 0.5, EASE.linear),
      transform: [{ translateX: -18 * lift }, { translateY: -46 * lift }, { rotate: `${-24 * lift}deg` }],
    };
  });
  const forkStyle = useAnimatedStyle(() => {
    const t = span(p.value, 0.45, 0.7, EASE.out);
    return { opacity: t, transform: [{ translateX: -24 * (1 - t) }] };
  });
  const knifeStyle = useAnimatedStyle(() => {
    const t = span(p.value, 0.5, 0.75, EASE.out);
    return { opacity: t, transform: [{ translateX: 24 * (1 - t) }] };
  });
  const rippleStyle = useAnimatedStyle(() => {
    const r = span(p.value, 0.45, 0.8, EASE.out);
    return { opacity: r > 0 && r < 1 ? 0.5 * (1 - r) : 0, transform: [{ scale: 0.7 + 0.5 * r }] };
  });

  return (
    <>
      <Halo breath={breath} />
      <Animated.View style={[sceneStyles.ripple, rippleStyle]} />
      <View style={sceneStyles.counter} />
      <Plate />
      <Dish />
      <Wisp x={72} top={56} rise={riseA} heat={heat} />
      <Wisp x={88} top={56} rise={riseB} heat={heat} />
      <Animated.View style={[styles.cloche, { left: PLATE.cx - 42 }, clocheStyle]}>
        <ClocheShape />
      </Animated.View>
      <Animated.View style={[styles.fork, forkStyle]}>
        <Svg width={10} height={30} viewBox="0 0 10 30">
          <Path d="M1.5 1 V8 Q1.5 12 5 12 Q8.5 12 8.5 8 V1" stroke={colors.primary} strokeWidth={1.6} strokeLinecap="round" fill="none" />
          <Path d="M3.8 1 V8 M6.2 1 V8" stroke={colors.primary} strokeWidth={1.4} strokeLinecap="round" />
          <Rect x={3.6} y={11} width={2.8} height={18} rx={1.4} fill={colors.primary} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.knife, knifeStyle]}>
        <Svg width={8} height={30} viewBox="0 0 8 30">
          <Path d="M2 1 Q7.5 4 6.5 14 H2 Z" fill={colors.primaryMuted} />
          <Rect x={2} y={13} width={4.5} height={16} rx={2.2} fill={colors.primary} />
        </Svg>
      </Animated.View>
      <Sparkle left={112} top={50} size={12} at={0.55} p={p} />
      <Sparkle left={40} top={60} size={10} at={0.62} p={p} />
    </>
  );
}

const styles = StyleSheet.create({
  plate: { position: 'absolute', top: PLATE.cy - 11, width: 84, height: 22 },
  main: {
    position: 'absolute',
    top: PLATE.cy - MAIN.height + 2,
    width: MAIN.width,
    height: MAIN.height,
    transformOrigin: '50% 100%',
  },
  drizzle: { ...StyleSheet.absoluteFill },
  leaf: { position: 'absolute', top: PLATE.cy - MAIN.height - 3, width: 14, height: 9 },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accentBright },
  cloche: { position: 'absolute', top: CLOCHE_TOP, width: 84, height: 50, transformOrigin: '50% 100%' },
  bell: { position: 'absolute', left: BELL.left, top: BELL.top, width: 28, height: 20, transformOrigin: '50% 100%' },
  bellButton: {
    position: 'absolute',
    left: BELL.left + 11,
    top: BELL.top - 2,
    width: 6,
    height: 6,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  wave: { position: 'absolute', left: BELL.left - 8, top: BELL.top - 22, width: 44, height: 22, transformOrigin: '50% 100%' },
  fork: { position: 'absolute', left: 26, top: 74, width: 10, height: 30 },
  knife: { position: 'absolute', left: 126, top: 74, width: 8, height: 30 },
});
