import React, { memo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, radii, spacing } from '../../theme';
import { AppText } from './Text';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

export type EmptyStateProps = {
  icon?: IconName;
  title?: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
};

/**
 * What a screen shows in place of its content — signed out, nothing yet, no
 * results — centred in the space it is given, with an optional way forward.
 *
 * It fills its parent (flex: 1), so inside a ScrollView or list give the
 * content container `flexGrow: 1` for it to sit in the middle of the screen.
 */
function EmptyStateBase({ icon, title, body, actionLabel, onAction, style }: EmptyStateProps) {
  return (
    <View style={[styles.root, style]}>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={28} color={colors.accent} />
        </View>
      ) : null}
      {title ? (
        <AppText variant="h2" align="center">
          {title}
        </AppText>
      ) : null}
      {body ? (
        <AppText variant="body" color="textMuted" align="center">
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} fullWidth={false} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { marginTop: spacing.xs },
});

export const EmptyState = memo(EmptyStateBase);
