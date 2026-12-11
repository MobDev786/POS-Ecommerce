import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

/** The web's palette for the table welcome. */
export const WELCOME = {
  ink: '#05314a',
  butter: '#f7f8fa',
  saffron: '#FCD7B1',
  cherry: '#dc841f',
  basil: '#2f9e44',
  muted: '#6b7280',
  line: '#e5e7eb',
  backdrop: '#021a28',
  white: '#ffffff',
} as const;

/** The web's curves, as UI-thread functions of 0..1. */
export const EASE = {
  /** cubic-bezier(.22,1,.36,1) */
  out: Easing.bezierFn(0.22, 1, 0.36, 1),
  /** cubic-bezier(.34,1.56,.64,1): overshoots, then settles. */
  spring: Easing.bezierFn(0.34, 1.56, 0.64, 1),
  /** The centred dialog on wide screens. */
  dialog: Easing.bezierFn(0.34, 1.36, 0.64, 1),
  /** Leaving: cubic-bezier(.4,0,1,1). */
  exit: Easing.bezierFn(0.4, 0, 1, 1),
  /** The tick's stroke. */
  draw: Easing.bezierFn(0.65, 0, 0.35, 1),
  shake: Easing.bezierFn(0.36, 0.07, 0.19, 0.97),
  /** CSS ease-in-out / ease-out / ease-in. */
  inOut: Easing.bezierFn(0.42, 0, 0.58, 1),
  easeOut: Easing.bezierFn(0, 0, 0.58, 1),
  easeIn: Easing.bezierFn(0.42, 0, 1, 1),
  linear: (t: number) => {
    'worklet';
    return t;
  },
};

/** How far one item of a staggered entrance is, 0..1, on the shared clock (ms). */
export function phase(clock: number, delay: number, duration: number): number {
  'worklet';
  return Math.min(1, Math.max(0, (clock - delay) / duration));
}

/**
 * A CSS-style keyframe track: `values` at `stops` (0..1), eased within each
 * segment as CSS eases between keyframes.
 */
export function keyframes(
  p: number,
  stops: readonly number[],
  values: readonly number[],
  ease: (t: number) => number,
): number {
  'worklet';
  for (let i = 0; i < stops.length - 1; i++) {
    if (p <= stops[i + 1]) {
      const span = stops[i + 1] - stops[i];
      const local = span > 0 ? (p - stops[i]) / span : 1;
      return values[i] + (values[i + 1] - values[i]) * ease(Math.max(0, local));
    }
  }
  return values[values.length - 1];
}

/**
 * Whether anything may move: off with the OS's reduce-motion setting, and
 * while the app is in the background so no loop runs unseen.
 */
export function useMotionAllowed(): boolean {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);

  return !reduced && active;
}

type LoopOptions = {
  enabled: boolean;
  delay?: number;
  /** Back and forth (a yoyo) rather than restarting. */
  reverse?: boolean;
  /** Start at 1, half a yoyo along: for a second element offset by half a cycle. */
  startAtEnd?: boolean;
  easing?: (t: number) => number;
};

/**
 * A 0→1 progress that repeats on the UI thread every `duration` ms while
 * enabled, and rests at its start otherwise. No JS timer is involved.
 */
export function useLoop(
  duration: number,
  { enabled, delay = 0, reverse = false, startAtEnd = false, easing = EASE.linear }: LoopOptions,
): SharedValue<number> {
  const from = startAtEnd ? 1 : 0;
  const progress = useSharedValue(from);

  useEffect(() => {
    progress.value = from;
    if (!enabled) {
      return undefined;
    }
    progress.value = withDelay(
      delay,
      withRepeat(withTiming(1 - from, { duration, easing }), -1, reverse),
    );
    return () => cancelAnimation(progress);
  }, [enabled, duration, delay, reverse, from, easing, progress]);

  return progress;
}

/**
 * An angle (degrees) turning once every `duration` ms. A change of speed
 * carries on from where it is rather than jumping back to the start.
 */
export function useSpin(duration: number, enabled: boolean): SharedValue<number> {
  const angle = useSharedValue(0);

  useEffect(() => {
    if (!enabled) {
      cancelAnimation(angle);
      return undefined;
    }
    const start = angle.value % 360;
    angle.value = start;
    angle.value = withRepeat(
      withTiming(start + 360, { duration, easing: EASE.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(angle);
  }, [duration, enabled, angle]);

  return angle;
}
