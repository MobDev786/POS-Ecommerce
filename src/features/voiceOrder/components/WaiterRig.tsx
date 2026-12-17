import React, { memo, useEffect, useRef } from 'react';
import { type ImageSourcePropType, StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

/** Where the waiter is in the story; each pose has its own idle motion. */
export type WaiterPose = 'arrive' | 'idle' | 'listen' | 'review' | 'missed';

type Layer = { name: LayerName; x: number; y: number; w: number; h: number; source: ImageSourcePropType };
type LayerName = 'armRight' | 'body' | 'head' | 'sleeveLeft' | 'tablet' | 'writingArm' | 'cuff' | 'sparks';

/** The rig's layers, back to front, in its 1254-point drawing. */
const LAYERS: Layer[] = [
  { name: 'armRight', x: 744, y: 566, w: 161, h: 420, source: require('../../../assets/images/voice/arm-right-sleeve.webp') },
  { name: 'body', x: 376, y: 400, w: 459, h: 854, source: require('../../../assets/images/voice/body.webp') },
  { name: 'head', x: 437, y: 93, w: 349, h: 368, source: require('../../../assets/images/voice/head.webp') },
  { name: 'sleeveLeft', x: 308, y: 550, w: 196, h: 300, source: require('../../../assets/images/voice/sleeve-left.webp') },
  { name: 'tablet', x: 677, y: 674, w: 364, h: 246, source: require('../../../assets/images/voice/tablet.webp') },
  { name: 'writingArm', x: 316, y: 629, w: 456, h: 355, source: require('../../../assets/images/voice/writing-arm.webp') },
  { name: 'cuff', x: 288, y: 765, w: 178, h: 143, source: require('../../../assets/images/voice/cuff.webp') },
  { name: 'sparks', x: 924, y: 531, w: 107, h: 110, source: require('../../../assets/images/voice/sparks.webp') },
];

export const RIG_SIZE = 1254;

/** The points each moving layer turns around, in the drawing. */
const PIVOTS: Partial<Record<LayerName, [number, number]>> = {
  head: [600, 440],
  writingArm: [370, 900],
  sparks: [980, 584],
};

type Props = {
  /** Drawing points to screen points. */
  scale: number;
  pose: WaiterPose;
  /** Goes up by one each time an item is noted: he nods, writes, sparks. */
  noted: number;
  reduceMotion: boolean;
  /** How far he walks in from, in screen points. */
  enterFrom: number;
  onArrived?: () => void;
};

const ARRIVE_MS = 1100;
/** He settles and turns to the customer before the mic shows. */
export const ARRIVED_AFTER_MS = 1900;

const ease = Easing.out(Easing.cubic);
const sway = Easing.inOut(Easing.sin);

/** A value that drifts between a and b and back, forever. */
const drift = (a: number, b: number, ms: number) =>
  withSequence(withTiming(a, { duration: ms / 4, easing: sway }), withRepeat(withSequence(withTiming(b, { duration: ms / 2, easing: sway }), withTiming(a, { duration: ms / 2, easing: sway })), -1, false));

function WaiterRigBase({ scale, pose, noted, reduceMotion, enterFrom, onArrived }: Props) {
  const manX = useSharedValue(pose === 'arrive' && !reduceMotion ? -enterFrom : 0);
  const manY = useSharedValue(0);
  const headR = useSharedValue(0);
  const headY = useSharedValue(0);
  const tabletY = useSharedValue(0);
  const armR = useSharedValue(0);
  const armX = useSharedValue(0);
  const sparks = useSharedValue(0);

  const arrived = useRef(onArrived);
  arrived.current = onArrived;

  // The pose's own motion.
  useEffect(() => {
    const all = [manX, manY, headR, headY, tabletY, armR, armX];
    all.forEach(v => cancelAnimation(v));
    if (reduceMotion) {
      all.forEach(v => {
        v.value = 0;
      });
      sparks.value = pose === 'review' ? 1 : 0;
      tabletY.value = pose === 'missed' ? 22 : 0;
      if (pose === 'arrive') {
        arrived.current?.();
      }
      return;
    }

    switch (pose) {
      case 'arrive': {
        manX.value = withDelay(100, withTiming(0, { duration: ARRIVE_MS, easing: ease }));
        // Little steps as he walks, fading as he stops.
        manY.value = withDelay(
          100,
          withSequence(
            ...[12, 9, 6, 3].flatMap(h => [
              withTiming(-h, { duration: 140, easing: Easing.out(Easing.quad) }),
              withTiming(0, { duration: 135, easing: Easing.in(Easing.quad) }),
            ]),
          ),
        );
        headR.value = withDelay(1100, withSequence(withTiming(-6, { duration: 400, easing: sway }), withTiming(-5, { duration: 1000 }), withTiming(0, { duration: 400, easing: sway })));
        headY.value = withDelay(1350, withSequence(withTiming(20, { duration: 175 }), withTiming(0, { duration: 175 })));
        tabletY.value = withDelay(1200, withSequence(withTiming(-12, { duration: 1200, easing: sway }), withTiming(0, { duration: 1200, easing: sway })));
        sparks.value = 0;
        const timer = setTimeout(() => arrived.current?.(), ARRIVED_AFTER_MS);
        return () => clearTimeout(timer);
      }
      case 'idle':
        manY.value = drift(-1.5, 1.5, 2800);
        headR.value = drift(-4, 4, 5600);
        tabletY.value = drift(6, -6, 2800);
        sparks.value = withTiming(0, { duration: 200 });
        break;
      case 'listen':
        manY.value = withTiming(0, { duration: 300 });
        headR.value = drift(4, -4, 6000);
        tabletY.value = drift(-7, 7, 3900);
        sparks.value = withTiming(0, { duration: 200 });
        break;
      case 'review':
        manY.value = withTiming(0, { duration: 300 });
        headY.value = withDelay(500, withSequence(withTiming(24, { duration: 175 }), withTiming(0, { duration: 175 }), withTiming(17, { duration: 175 }), withTiming(0, { duration: 175 })));
        headR.value = withDelay(1400, withSequence(withTiming(5, { duration: 400, easing: sway }), withTiming(5, { duration: 700 }), withTiming(0, { duration: 400, easing: sway }), drift(-3, 3, 7000)));
        tabletY.value = withTiming(0, { duration: 300 });
        sparks.value = withDelay(400, withTiming(1, { duration: 200 }));
        break;
      case 'missed':
        manY.value = withTiming(0, { duration: 300 });
        // A shake of the head, and the pad drops: he didn't get it.
        headR.value = withDelay(200, withSequence(withTiming(7, { duration: 300 }), withTiming(-6, { duration: 350 }), withTiming(6, { duration: 350 }), withTiming(0, { duration: 300 }), withDelay(1500, drift(-3, 3, 7000))));
        tabletY.value = withDelay(300, withSequence(withTiming(22, { duration: 500, easing: sway }), withDelay(1200, withTiming(0, { duration: 500, easing: sway }))));
        sparks.value = withTiming(0, { duration: 200 });
        break;
    }
    return undefined;
  }, [pose, reduceMotion, manX, manY, headR, headY, tabletY, armR, armX, sparks]);

  // A noted item: nod, write it down, a spark.
  const lastNoted = useRef(noted);
  useEffect(() => {
    if (noted <= lastNoted.current || pose !== 'listen' || reduceMotion) {
      lastNoted.current = noted;
      return;
    }
    lastNoted.current = noted;
    headY.value = withSequence(withTiming(21.6, { duration: 160 }), withTiming(0, { duration: 160 }), withTiming(12, { duration: 160 }), withTiming(0, { duration: 160 }));
    armR.value = withSequence(withRepeat(withSequence(withTiming(1.9, { duration: 68 }), withTiming(-1.9, { duration: 68 })), 12, true), withTiming(0, { duration: 100 }));
    armX.value = withSequence(withTiming(-10, { duration: 80 }), withTiming(16, { duration: 1500 }), withTiming(0, { duration: 250 }));
    sparks.value = withSequence(withTiming(1, { duration: 200 }), withDelay(500, withTiming(0, { duration: 200 })));
  }, [noted, pose, reduceMotion, headY, armR, armX, sparks]);

  const manStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: manX.value }, { translateY: manY.value * scale }],
  }));
  const headStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: headY.value * scale }, { rotate: `${headR.value}deg` }],
  }));
  const tabletStyle = useAnimatedStyle(() => ({ transform: [{ translateY: tabletY.value * scale }] }));
  const armStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: armX.value * scale }, { rotate: `${armR.value}deg` }],
  }));
  const sparksStyle = useAnimatedStyle(() => ({ opacity: sparks.value, transform: [{ scale: 0.6 + 0.4 * sparks.value }] }));


  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[{ width: RIG_SIZE * scale, height: RIG_SIZE * scale }, manStyle]}>
      {LAYERS.map(layer => {
        const pivot = PIVOTS[layer.name];
        return (
          <Animated.Image
            key={layer.name}
            source={layer.source}
            resizeMode="stretch"
            style={[
              styles.layer,
              {
                left: layer.x * scale,
                top: layer.y * scale,
                width: layer.w * scale,
                height: layer.h * scale,
              },
              pivot && { transformOrigin: [(pivot[0] - layer.x) * scale, (pivot[1] - layer.y) * scale, 0] },
              layer.name === 'head' && headStyle,
              layer.name === 'tablet' && tabletStyle,
              layer.name === 'writingArm' && armStyle,
              layer.name === 'sparks' && sparksStyle,
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

export const WaiterRig = memo(WaiterRigBase);

const styles = StyleSheet.create({
  layer: { position: 'absolute' },
});
