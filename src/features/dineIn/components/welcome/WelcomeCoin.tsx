import React, {
  memo,
  useEffect,
  useId,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Text as SvgText,
  TextPath,
} from 'react-native-svg';

import type { CoinTone } from '../../tableWelcome';
import { EASE, useLoop, useSpin } from './motion';

type Tone = { rim: readonly string[]; disc: readonly string[]; text: string; glow: string };

/** The web's four coin metals. */
export const COIN_TONES: Record<CoinTone, Tone> = {
  copper: {
    rim: ['#f7c894', '#b86b2a', '#6b360f', '#3f1f07'],
    disc: ['#f0b679', '#cf8645', '#a35b22', '#6f3a12'],
    text: '#3d1f08',
    glow: 'rgba(220,132,31,0.55)',
  },
  navy: {
    rim: ['#5aa3c9', '#0d4f72', '#05314a', '#01131d'],
    disc: ['#2b7ea8', '#0f557a', '#05314a', '#021a28'],
    text: '#FCD7B1',
    glow: 'rgba(5,49,74,0.5)',
  },
  green: {
    rim: ['#a8e8b8', '#2f9e44', '#1a6b2b', '#0d3a16'],
    disc: ['#7fd896', '#3fae55', '#268a3a', '#15561f'],
    text: '#ffffff',
    glow: 'rgba(47,158,68,0.5)',
  },
  ember: {
    rim: ['#f5b0a0', '#c94a32', '#8a2716', '#4f1409'],
    disc: ['#f08f74', '#d4573c', '#a83a24', '#6e2112'],
    text: '#ffffff',
    glow: 'rgba(201,74,50,0.45)',
  },
};

const RIM = 5;
const VIEWBOX = 200;
const RING_RADIUS = 76;
const COOLDOWN_RADIUS = 94;
const COOLDOWN_LENGTH = 2 * Math.PI * COOLDOWN_RADIUS;
/** 145° in CSS terms: from upper-left to lower-right, a little steeper than diagonal. */
const RIM_ANGLE = { x1: 0.213, y1: 0.09, x2: 0.787, y2: 0.91 };
const GROOVES = Array.from({ length: 15 }, (_, i) => 36 + i * 4);
const STOPS = [0, 0.35, 0.7, 1];
/** A circle the ring text runs along, starting at 12 o'clock, clockwise. */
const RING_PATH = `M 100,${100 - RING_RADIUS} a ${RING_RADIUS},${RING_RADIUS} 0 1,1 -0.01,0`;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * SVG has no conic gradient, so the sheen is a fan of thin slices whose
 * brightness falls off smoothly either side of two highlights (top, and a
 * fainter one opposite), which reads as the web's conic sheen.
 */
const SHEEN_SLICES = (() => {
  const step = 4;
  const slices: { d: string; opacity: number }[] = [];
  const point = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(100 + 100 * Math.cos(rad)).toFixed(2)} ${(100 + 100 * Math.sin(rad)).toFixed(2)}`;
  };
  for (let deg = 0; deg < 360; deg += step) {
    const mid = deg + step / 2;
    const fromTop = Math.min(mid, 360 - mid);
    const fromBottom = Math.abs(mid - 180);
    const opacity = 0.22 * Math.exp(-((fromTop / 28) ** 2)) + 0.08 * Math.exp(-((fromBottom / 22) ** 2));
    if (opacity > 0.004) {
      slices.push({
        d: `M100 100 L${point(deg)} A100 100 0 0 1 ${point(deg + step + 0.4)} Z`,
        opacity,
      });
    }
  }
  return slices;
})();

export type WelcomeCoinProps = {
  tone: CoinTone;
  size: number;
  /** Already repeated and upper-cased (see ringLine). */
  ringText: string;
  /** Faster ring while a call is out. */
  busy?: boolean;
  /** The suggested action: expanding rings round the coin. */
  halo: boolean;
  disabled: boolean;
  /** The cooldown arc, emptying as the seconds run out. */
  cooldown?: { secondsLeft: number; total: number } | null;
  motion: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  ref?: Ref<ComponentRef<typeof View>>;
  /** The icon and caption in the middle. */
  children: ReactNode;
};

/**
 * A round, metal "coin" button, built as the web's from the outside in: rim,
 * disc, grooves, sheen, inner ring, the turning rim text, the centre, the
 * cooldown arc and the halo.
 */
function WelcomeCoinBase({
  tone,
  size,
  ringText,
  busy = false,
  halo,
  disabled,
  cooldown,
  motion,
  accessibilityLabel,
  onPress,
  ref,
  children,
}: WelcomeCoinProps) {
  const t = COIN_TONES[tone];
  const id = useId().replace(/:/g, '');
  const disc = size - RIM * 2;

  const press = useSharedValue(1);
  const textAngle = useSpin(busy ? 3200 : 26000, motion);
  const sheenAngle = useSpin(9000, motion);
  const haloA = useLoop(2600, { enabled: motion && halo });
  const haloB = useLoop(2600, { enabled: motion && halo, delay: 1300 });

  const left = useSharedValue(cooldown ? cooldown.secondsLeft / cooldown.total : 0);
  useEffect(() => {
    const fraction = cooldown ? cooldown.secondsLeft / cooldown.total : 0;
    left.value = motion ? withTiming(fraction, { duration: 1000, easing: EASE.linear }) : fraction;
  }, [cooldown, motion, left]);

  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const textStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${textAngle.value}deg` }] }));
  const sheenStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sheenAngle.value}deg` }] }));
  const haloAStyle = useAnimatedStyle(() => ({
    opacity: 1 - EASE.easeOut(haloA.value),
    transform: [{ scale: 1 + 0.3 * EASE.easeOut(haloA.value) }],
  }));
  const haloBStyle = useAnimatedStyle(() => ({
    opacity: haloB.value === 0 ? 0 : 1 - EASE.easeOut(haloB.value),
    transform: [{ scale: 1 + 0.3 * EASE.easeOut(haloB.value) }],
  }));
  const cooldownProps = useAnimatedProps(() => ({
    strokeDashoffset: COOLDOWN_LENGTH * (1 - left.value),
  }));

  const round = { width: size, height: size, borderRadius: size / 2 };

  return (
    <View style={[styles.slot, round]}>
      {halo && motion ? (
        <>
          <Animated.View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            style={[styles.halo, round, { borderColor: t.glow }, haloAStyle]}
          />
          <Animated.View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            style={[styles.halo, round, { borderColor: t.glow }, haloBStyle]}
          />
        </>
      ) : null}

      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled, busy }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => {
          press.value = motion ? withSpring(0.94, { damping: 15, stiffness: 300 }) : 1;
        }}
        onPressOut={() => {
          press.value = motion ? withSpring(1, { damping: 12, stiffness: 220 }) : 1;
        }}
      >
        <Animated.View style={[round, { boxShadow: `0 10px 26px ${t.glow}` }, pressStyle]}>
          {/* 1. Rim */}
          <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={`${id}rim`} {...RIM_ANGLE}>
                {t.rim.map((color, i) => (
                  <Stop key={color} offset={STOPS[i]} stopColor={color} />
                ))}
              </LinearGradient>
            </Defs>
            <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id}rim)`} />
          </Svg>

          {/* 2–4. Disc with its inset shadow, grooves and turning sheen */}
          <View
            style={[
              styles.disc,
              {
                top: RIM,
                left: RIM,
                width: disc,
                height: disc,
                borderRadius: disc / 2,
              },
            ]}
          >
            <Svg width={disc} height={disc} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
              <Defs>
                <RadialGradient id={`${id}disc`} cx="34%" cy="28%" r="80%">
                  {t.disc.map((color, i) => (
                    <Stop key={color} offset={STOPS[i]} stopColor={color} />
                  ))}
                </RadialGradient>
              </Defs>
              <Circle cx={100} cy={100} r={100} fill={`url(#${id}disc)`} />
              {GROOVES.map(r => (
                <Circle
                  key={r}
                  cx={100}
                  cy={100}
                  r={r}
                  fill="none"
                  stroke="#000"
                  strokeOpacity={0.05}
                  strokeWidth={0.6}
                />
              ))}
            </Svg>
            <Animated.View
              pointerEvents="none"
              renderToHardwareTextureAndroid
              style={[StyleSheet.absoluteFill, sheenStyle]}
            >
              <Svg width={disc} height={disc} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
                {SHEEN_SLICES.map(slice => (
                  <Path key={slice.d} d={slice.d} fill="#fff" fillOpacity={slice.opacity} />
                ))}
              </Svg>
            </Animated.View>
          </View>

          {/* 5. Inner ring, and 8. the cooldown arc from 12 o'clock */}
          <Svg
            width={size}
            height={size}
            viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Circle
              cx={100}
              cy={100}
              r={58}
              fill="none"
              stroke="#000"
              strokeOpacity={0.2}
              strokeWidth={1}
            />
            {cooldown ? (
              <AnimatedCircle
                cx={100}
                cy={100}
                r={COOLDOWN_RADIUS}
                fill="none"
                stroke={t.text}
                strokeOpacity={0.9}
                strokeWidth={4}
                strokeLinecap="round"
                strokeDasharray={COOLDOWN_LENGTH}
                rotation={-90}
                origin="100, 100"
                animatedProps={cooldownProps}
              />
            ) : null}
          </Svg>

          {/* 6. Rim text, turning */}
          <Animated.View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            style={[StyleSheet.absoluteFill, textStyle]}
          >
            <Svg width={size} height={size} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}>
              <Defs>
                <Path id={`${id}ring`} d={RING_PATH} />
              </Defs>
              <SvgText
                fill={t.text}
                fillOpacity={0.85}
                fontSize={12.5}
                fontFamily="Nunito-ExtraBold"
              >
                <TextPath href={`#${id}ring`}>{ringText}</TextPath>
              </SvgText>
            </Svg>
          </Animated.View>

          {/* 7. Centre */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centre]}>
            {children}
          </View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', borderWidth: 2 },
  /** Light catching the top edge, shade under the bottom: the web's inset shadow. */
  disc: {
    position: 'absolute',
    overflow: 'hidden',
    boxShadow: 'inset 0 3px 6px rgba(255,255,255,0.35), inset 0 -6px 12px rgba(0,0,0,0.35)',
  },
  centre: { alignItems: 'center', justifyContent: 'center', gap: 4 },
});

export const WelcomeCoin = memo(WelcomeCoinBase);
