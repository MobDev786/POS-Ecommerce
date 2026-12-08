import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Icon, type IconName } from '../../../components/ui';
import { colors, radii, spacing } from '../../../theme';
import type { ProgressStep, StepState } from '../orderProgress';
import { t } from '../../../i18n/setup';

/**
 * An order's progress as the web shows it while the restaurant decides:
 * four steps down the side, each done, in progress, rejected or still ahead.
 */

const STEP_ICON: Record<ProgressStep['key'], IconName> = {
  sent: 'check',
  accept: 'store',
  payment: 'card',
  prepare: 'bag',
};

const MARK = 34;

const markStyle = (state: StepState) => {
  switch (state) {
    case 'done':
      return { backgroundColor: colors.success, borderColor: colors.success };
    case 'current':
      return { backgroundColor: colors.accentSurface, borderColor: colors.accentSoft };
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
      return { name: STEP_ICON[step.key], color: colors.accent };
    default:
      return { name: STEP_ICON[step.key], color: colors.textSubtle };
  }
};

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
              <View style={[styles.mark, markStyle(step.state)]}>
                <Icon name={icon.name} size={16} color={icon.color} filled={step.state === 'current'} />
              </View>
              {last ? null : (
                <View style={[styles.connector, step.state === 'done' ? styles.connectorDone : null]} />
              )}
            </View>
            <View style={styles.labelRow}>
              <AppText
                variant="h3"
                color={step.state === 'todo' ? 'textSubtle' : step.state === 'rejected' ? 'danger' : 'text'}>
                {step.label}
              </AppText>
              {step.state === 'current' ? (
                <AppText variant="h3" color="textSubtle">
                  •••
                </AppText>
              ) : null}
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
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connector: { width: 2, height: spacing.xl, backgroundColor: colors.border },
  connectorDone: { backgroundColor: colors.success },
  labelRow: {
    flex: 1,
    height: MARK,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
