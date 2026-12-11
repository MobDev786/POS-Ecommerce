import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText, Icon, type IconName } from '../../../components/ui';
import { colors, radii, spacing } from '../../../theme';
import type { ProgressStep, StepState } from '../orderProgress';
import { t } from '../../../i18n/setup';

/**
 * A tracked flow's steps down the side, each done, in progress, rejected or
 * still ahead. Shared by orders and reservations; each flow names its icons.
 */

const MARK = 36;
const GAP = 22;

const markStyle = (state: StepState) => {
  switch (state) {
    case 'done':
      return { backgroundColor: colors.success, borderColor: colors.success };
    case 'current':
      return { backgroundColor: colors.accentSurface, borderColor: colors.accent };
    case 'rejected':
      return { backgroundColor: colors.danger, borderColor: colors.danger };
    default:
      return { backgroundColor: colors.surfaceMuted, borderColor: colors.surfaceMuted };
  }
};

const markIcon = (step: ProgressStep): { name: IconName; color: string } => {
  switch (step.state) {
    case 'done':
      return { name: 'check', color: colors.textInverse };
    case 'rejected':
      return { name: 'close', color: colors.textInverse };
    case 'current':
      return { name: step.icon, color: colors.accent };
    default:
      return { name: step.icon, color: colors.textSubtle };
  }
};

/** A soft ring breathing out of the step being waited on. */
function Halo() {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) {
      pulse.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
    }
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 0.55 }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.halo, style]} />;
}

/** "•••", one dot after another, while the step is in progress. */
function Dots() {
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map(index => (
        <Dot key={index} delay={index * 180} />
      ))}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const reduceMotion = useReducedMotion();
  const lift = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) {
      lift.value = withDelay(
        delay,
        withRepeat(withSequence(withTiming(1, { duration: 360 }), withTiming(0, { duration: 360 })), -1, false),
      );
    }
    return () => cancelAnimation(lift);
  }, [delay, lift, reduceMotion]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + lift.value * 0.65,
    transform: [{ translateY: -lift.value * 2 }],
  }));
  return <Animated.View style={[styles.dot, style]} />;
}

function OrderTimelineBase({ steps }: { steps: readonly ProgressStep[] }) {
  return (
    <View accessibilityRole="list">
      {steps.map((step, index) => {
        const icon = markIcon(step);
        const last = index === steps.length - 1;
        return (
          <View
            key={step.key}
            style={styles.row}
            accessible
            accessibilityLabel={t('app.orders.stepLabel', { step: step.label, state: t(ACCESSIBLE_STATE[step.state]) })}>
            <View style={styles.rail}>
              <View style={styles.markBox}>
                {step.state === 'current' ? <Halo /> : null}
                <View style={[styles.mark, markStyle(step.state)]}>
                  <Icon name={icon.name} size={16} color={icon.color} filled={step.state === 'current'} />
                </View>
              </View>
              {last ? null : (
                <View style={[styles.connector, step.state === 'done' ? styles.connectorDone : null]} />
              )}
            </View>
            <View style={styles.labelRow}>
              <AppText
                variant={step.state === 'todo' ? 'body' : 'bodyStrong'}
                color={step.state === 'todo' ? 'textSubtle' : step.state === 'rejected' ? 'danger' : 'text'}
                style={styles.label}>
                {step.label}
              </AppText>
              {step.state === 'current' ? <Dots /> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Keys, read when spoken so they follow the language. */
const ACCESSIBLE_STATE: Record<StepState, string> = {
  done: 'app.orders.stepDone',
  current: 'app.orders.stepCurrent',
  rejected: 'app.orders.stepRejected',
  todo: 'app.orders.stepTodo',
};

export const OrderTimeline = memo(OrderTimelineBase);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: MARK },
  markBox: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  halo: {
    position: 'absolute',
    width: MARK,
    height: MARK,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connector: { width: 2, height: GAP, borderRadius: 1, backgroundColor: colors.border, marginVertical: 2 },
  connectorDone: { backgroundColor: colors.success },
  labelRow: { flex: 1, height: MARK, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flexShrink: 1 },
  dots: { flexDirection: 'row', gap: 4, paddingTop: 2 },
  dot: { width: 5, height: 5, borderRadius: radii.pill, backgroundColor: colors.textSubtle },
});
