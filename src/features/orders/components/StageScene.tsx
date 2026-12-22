import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors, radii } from '../../../theme';
import { EASE, useLoop, useMotionAllowed } from '../../dineIn/components/welcome/motion';
import type { SceneStage } from '../orderTracking';

/**
 * The live order's picture for the two kitchen stages, drawn in the app's
 * navy and orange instead of an icon and a line of words:
 *
 * - Kitchen: a pot on the hob, its lid rattling, steam rising and the flame
 *   flickering under it, over a slowly breathing halo.
 * - Packed: the packing told as a loop: food dropped into a paper bag, the
 *   top folded and sealed, then a green tick to say it's ready.
 *
 * Loops run on the UI thread and stop with the OS's reduce-motion setting or
 * while the app is in the background; then the finished picture holds still.
 */

const W = 160;
const H = 130;
const HALO = 120;

type Props = { stage: SceneStage; label: string };

function StageSceneBase({ stage, label }: Props) {
  return (
    <Animated.View
      key={stage}
      entering={FadeIn.duration(280)}
      style={styles.stage}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}>
      {stage === 'preparing' ? <KitchenScene /> : <PackedScene />}
    </Animated.View>
  );
}

export const StageScene = memo(StageSceneBase);

/** The soft disc behind both scenes, breathing in and out. */
function Halo({ breath }: { breath: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + 0.08 * breath.value }],
    opacity: 0.75 + 0.25 * breath.value,
  }));
  return <Animated.View style={[styles.halo, style]} />;
}

// ─── Kitchen ────────────────────────────────────────────────────────────────

const STEAM_X = [58, 74, 90] as const;
const FLAME_X = [64, 75, 86] as const;

function KitchenScene() {
  const moving = useMotionAllowed();
  const breath = useLoop(2400, { enabled: moving, reverse: true, easing: EASE.inOut });
  const rattle = useLoop(1400, { enabled: moving });
  const flicker = useLoop(420, { enabled: moving, reverse: true, easing: EASE.inOut });

  // A rattle is two quick knocks, then the lid rests for the rest of the beat.
  const lidStyle = useAnimatedStyle(() => {
    const p = rattle.value;
    const knock = p < 0.3 ? Math.sin((p / 0.3) * Math.PI * 4) : 0;
    return { transform: [{ translateY: -Math.abs(knock) * 3 }, { rotate: `${knock * 4}deg` }] };
  });

  return (
    <>
      <Halo breath={breath} />
      {STEAM_X.map((x, i) => (
        <Steam key={x} x={x} delay={i * 520} moving={moving} />
      ))}
      <View style={styles.pot}>
        <Svg width={120} height={80} viewBox="0 0 120 80">
          <Rect x={8} y={36} width={16} height={9} rx={4.5} fill={colors.primaryMuted} />
          <Rect x={96} y={36} width={16} height={9} rx={4.5} fill={colors.primaryMuted} />
          <Path d="M22 30 H98 V58 Q98 74 82 74 H38 Q22 74 22 58 Z" fill={colors.primary} />
          <Rect x={18} y={27} width={84} height={7} rx={3.5} fill={colors.primaryDark} />
          <Path d="M33 42 V60" stroke={colors.textInverse} strokeOpacity={0.28} strokeWidth={4} strokeLinecap="round" />
        </Svg>
      </View>
      <Animated.View style={[styles.lid, lidStyle]}>
        <Svg width={92} height={26} viewBox="0 0 92 26">
          <Path d="M4 24 Q46 -2 88 24 Z" fill={colors.accent} />
          <Rect x={2} y={21} width={88} height={5} rx={2.5} fill={colors.accentPressed} />
          <Circle cx={46} cy={7} r={5} fill={colors.accentPressed} />
        </Svg>
      </Animated.View>
      {FLAME_X.map((x, i) => (
        <Flame key={x} x={x} tall={i === 1} flicker={flicker} />
      ))}
    </>
  );
}

/** One wisp: rises from the lid, sways, and fades out. */
function Steam({ x, delay, moving }: { x: number; delay: number; moving: boolean }) {
  const rise = useLoop(1560, { enabled: moving, delay, easing: Easing.out(Easing.quad) });
  const style = useAnimatedStyle(() => {
    const p = rise.value;
    if (!moving) return { opacity: 0.5, transform: [{ translateY: -10 }] };
    return {
      opacity: p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75,
      transform: [{ translateY: -26 * p }, { translateX: Math.sin(p * Math.PI * 2) * 3 }, { scale: 0.8 + 0.4 * p }],
    };
  });
  return (
    <Animated.View style={[styles.steam, { left: x - 6 }, style]}>
      <Svg width={12} height={26} viewBox="0 0 12 26">
        <Path
          d="M6 25 C1 19 11 15 6 9 C3 5 8 3 6 1"
          stroke={colors.accentBright}
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

function Flame({ x, tall, flicker }: { x: number; tall: boolean; flicker: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // Neighbouring tongues move against each other, like a real flame.
    const f = tall ? flicker.value : 1 - flicker.value;
    return { transform: [{ scaleY: 0.82 + 0.3 * f }, { scaleX: 1.05 - 0.1 * f }] };
  });
  return (
    <Animated.View style={[styles.flame, tall ? styles.flameTall : styles.flameShort, { left: x - 5 }, style]}>
      <Svg width={10} height={tall ? 16 : 12} viewBox="0 0 10 16" preserveAspectRatio="none">
        <Path d="M5 0 C9 6 10 9 10 11 A5 5 0 0 1 0 11 C0 9 1 6 5 0 Z" fill={tall ? colors.accent : colors.accentBright} />
      </Svg>
    </Animated.View>
  );
}

// ─── Packed ─────────────────────────────────────────────────────────────────

/** Kraft paper, for the bag: the one colour here that isn't the app's own. */
const KRAFT = { paper: '#D9B68A', fold: '#C9A06F', inside: '#A87E50', crease: '#9C7448' } as const;

/** One telling of the packing, then it starts again. */
const PACK_CYCLE = 5600;
/** Where the story rests when nothing may move: packed, sealed and ticked. */
const PACKED_STILL = 0.8;

// Where the bag sits in the 160 × 130 stage.
const BAG = { left: 44, top: 50, width: 72, height: 70 } as const;
const FLAP_HEIGHT = 22;

/** The food, each dropped in its turn: from, to, where it rests. */
const ITEMS = [
  { kind: 'box', left: 50, width: 28, height: 20, from: 0.06, to: 0.17 },
  { kind: 'wrap', left: 70, width: 22, height: 16, from: 0.16, to: 0.27 },
  { kind: 'cup', left: 88, width: 18, height: 28, from: 0.26, to: 0.37 },
] as const;
type Item = (typeof ITEMS)[number];

/** When each item lands, for the bag's little give. */
const LANDINGS = ITEMS.map(item => item.to);
const FOLD = [0.42, 0.54] as const;
const SEAL = [0.54, 0.62] as const;
const TICK = [0.62, 0.7] as const;

/**
 * 0 → 1 across [from, to], eased; held at either end. The easing has no
 * default: a worklet can't see a default parameter's outside value.
 */
function span(p: number, from: number, to: number, ease: (t: number) => number): number {
  'worklet';
  return ease(Math.min(1, Math.max(0, (p - from) / (to - from))));
}

/**
 * The packing, told in one loop: an open paper bag, the food dropped in one
 * piece at a time (the bag gives a little as each lands), the top folded down,
 * an orange seal stamped on it, then a green tick and a ripple to say it's
 * ready, with sparkles while it waits. Then it fades and packs again.
 */
function PackedScene() {
  const moving = useMotionAllowed();
  const breath = useLoop(2400, { enabled: moving, reverse: true, easing: EASE.inOut });
  const clock = useLoop(PACK_CYCLE, { enabled: moving });
  const p = useDerivedValue(() => (moving ? clock.value : PACKED_STILL));

  const sceneStyle = useAnimatedStyle(() => ({
    opacity: Math.min(span(p.value, 0, 0.05, EASE.out), 1 - span(p.value, 0.93, 1, EASE.linear)),
  }));

  const bagStyle = useAnimatedStyle(() => {
    let give = 0;
    for (const at of LANDINGS) give = Math.max(give, 1 - Math.abs(p.value - at) / 0.035);
    // The seal is pressed on, so the bag dips once more under it.
    give = Math.max(give, 0.7 * (1 - Math.abs(p.value - (SEAL[0] + 0.03)) / 0.035));
    return { transform: [{ scaleY: 1 - 0.05 * give }, { scaleX: 1 + 0.03 * give }] };
  });

  // The top: up behind the food while open (we see the inside of the back),
  // then folded down over the front. A flip about the bag's top edge.
  const fold = useDerivedValue(() => span(p.value, FOLD[0], FOLD[1], EASE.inOut));
  const backFlapStyle = useAnimatedStyle(() => ({
    opacity: fold.value < 0.5 ? 1 : 0,
    transform: [{ scaleY: -1 + 2 * fold.value }],
  }));
  const frontFlapStyle = useAnimatedStyle(() => ({
    opacity: fold.value < 0.5 ? 0 : 1,
    transform: [{ scaleY: -1 + 2 * fold.value }],
  }));

  const sealStyle = useAnimatedStyle(() => {
    const s = span(p.value, SEAL[0], SEAL[1], EASE.spring);
    return { opacity: Math.min(1, s * 3), transform: [{ scale: 1.8 - 0.8 * s }, { rotate: `${-25 * (1 - s)}deg` }] };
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
      <Animated.View style={[styles.ripple, rippleStyle]} />
      <Animated.View style={[StyleSheet.absoluteFill, sceneStyle]}>
        <View style={styles.bagShadow} />
        <Animated.View style={[styles.bag, bagStyle]}>
          <Animated.View style={[styles.flap, backFlapStyle]}>
            <Flap fill={KRAFT.inside} />
          </Animated.View>
          {ITEMS.map(item => (
            <FallingItem key={item.kind} item={item} p={p} />
          ))}
          <View style={styles.bagFront}>
            <Svg width={BAG.width} height={BAG.height} viewBox={`0 0 ${BAG.width} ${BAG.height}`}>
              <Path d="M0 0 H72 V66 Q72 70 68 70 H4 Q0 70 0 66 Z" fill={KRAFT.paper} />
              <Rect x={0} y={0} width={7} height={70} fill={KRAFT.fold} />
              <Rect x={65} y={0} width={7} height={70} fill={KRAFT.fold} />
              <Path d="M7 2 V68 M65 2 V68" stroke={KRAFT.crease} strokeOpacity={0.45} strokeWidth={1} />
              <Path d="M3 58 H69" stroke={KRAFT.crease} strokeOpacity={0.35} strokeWidth={1.2} />
              <Path d="M0 1 H72" stroke={KRAFT.crease} strokeOpacity={0.6} strokeWidth={2} />
            </Svg>
          </View>
          <Animated.View style={[styles.flap, frontFlapStyle]}>
            <Flap fill={KRAFT.fold} />
          </Animated.View>
          <Animated.View style={[styles.seal, sealStyle]}>
            <Svg width={20} height={20} viewBox="0 0 20 20">
              <Circle cx={10} cy={10} r={10} fill={colors.accent} />
              <Circle cx={10} cy={10} r={6.5} stroke={colors.textInverse} strokeWidth={1.4} fill="none" />
              <Circle cx={10} cy={10} r={2.2} fill={colors.textInverse} />
            </Svg>
          </Animated.View>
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

/** The bag's top, with the serrated edge paper bags are cut with. */
function Flap({ fill }: { fill: string }) {
  return (
    <Svg width={BAG.width} height={FLAP_HEIGHT} viewBox={`0 0 ${BAG.width} ${FLAP_HEIGHT}`}>
      <Path
        d="M0 0 H72 V16 L66 22 L60 16 L54 22 L48 16 L42 22 L36 16 L30 22 L24 16 L18 22 L12 16 L6 22 L0 16 Z"
        fill={fill}
      />
      <Path d="M0 1 H72" stroke={KRAFT.crease} strokeOpacity={0.6} strokeWidth={2} />
    </Svg>
  );
}

/**
 * One piece of food: dropped from above into the open bag, settling with a
 * small overshoot, its top peeking out until the fold pushes it down inside.
 */
function FallingItem({ item, p }: { item: Item; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const drop = span(p.value, item.from, item.to, EASE.spring);
    const sink = span(p.value, FOLD[0], FOLD[0] + 0.05, EASE.out);
    // Bag coordinates: the front's top edge is 0. Rests peeking 12 above it.
    const start = -BAG.top - item.height;
    const rest = -12;
    return {
      // Gone once inside: the closing fade would otherwise show it through the paper.
      opacity: p.value < item.from || sink >= 1 ? 0 : 1,
      transform: [{ translateY: start + (rest - start) * drop + (item.height + 14) * sink }],
    };
  });
  return (
    <Animated.View style={[styles.item, { left: item.left - BAG.left, width: item.width, height: item.height }, style]}>
      <Svg width={item.width} height={item.height} viewBox={`0 0 ${item.width} ${item.height}`}>
        {item.kind === 'box' ? (
          <>
            <Rect x={0} y={0} width={28} height={20} rx={3} fill={colors.primary} />
            <Rect x={0} y={7} width={28} height={4} fill={colors.accent} />
          </>
        ) : item.kind === 'wrap' ? (
          <>
            <Rect x={0} y={2} width={22} height={14} rx={7} fill={colors.accentBright} />
            <Path d="M5 5 L9 13 M11 5 L15 13" stroke={colors.textInverse} strokeOpacity={0.6} strokeWidth={1.6} strokeLinecap="round" />
          </>
        ) : (
          <>
            <Path d="M11 0 L13 6" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" />
            <Rect x={1} y={5} width={16} height={4} rx={2} fill={colors.surface} />
            <Path d="M2 9 H16 L14.5 28 H3.5 Z" fill={colors.accent} />
          </>
        )}
      </Svg>
    </Animated.View>
  );
}

const SPARKLES = [
  { left: 22, top: 34, size: 13, at: 0.64 },
  { left: 128, top: 72, size: 11, at: 0.68 },
  { left: 30, top: 98, size: 12, at: 0.72 },
] as const;

/** A four-point star that twinkles twice once the bag is ready. */
function Sparkle({ left, top, size, at, p }: { left: number; top: number; size: number; at: number; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = span(p.value, at, at + 0.2, EASE.linear);
    const peak = t <= 0 || t >= 1 ? 0 : Math.abs(Math.sin(t * Math.PI * 2));
    return { opacity: peak, transform: [{ scale: 0.3 + 0.7 * peak }, { rotate: `${t * 180}deg` }] };
  });
  return (
    <Animated.View style={[styles.sparkle, { left, top, width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z" fill={colors.accentBright} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { width: W, height: H, alignSelf: 'center' },
  halo: {
    position: 'absolute',
    left: (W - HALO) / 2,
    top: 12,
    width: HALO,
    height: HALO,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },

  pot: { position: 'absolute', left: 20, top: 40 },
  lid: { position: 'absolute', left: 34, top: 43 },
  steam: { position: 'absolute', top: 20, width: 12, height: 26 },
  flame: { position: 'absolute', width: 10, transformOrigin: 'bottom' },
  flameTall: { height: 16, top: 112 },
  flameShort: { height: 12, top: 116 },

  ripple: {
    position: 'absolute',
    left: (W - HALO) / 2,
    top: 12,
    width: HALO,
    height: HALO,
    borderRadius: radii.pill,
    borderWidth: 3,
    borderColor: colors.accent,
  },
  bagShadow: {
    position: 'absolute',
    left: BAG.left + 4,
    top: BAG.top + BAG.height - 4,
    width: BAG.width - 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    opacity: 0.16,
  },
  bag: { position: 'absolute', ...BAG, transformOrigin: 'bottom' },
  bagFront: { ...StyleSheet.absoluteFill },
  flap: { position: 'absolute', left: 0, top: 0, width: BAG.width, height: FLAP_HEIGHT, transformOrigin: 'top' },
  item: { position: 'absolute', top: 0 },
  seal: { position: 'absolute', left: BAG.width / 2 - 10, top: FLAP_HEIGHT - 12, width: 20, height: 20 },
  tick: {
    position: 'absolute',
    left: BAG.left + BAG.width - 14,
    top: BAG.top - 18,
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    borderWidth: 3,
    borderColor: colors.surface,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkle: { position: 'absolute' },
});
