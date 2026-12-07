import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, SheetModal } from '../../../components/ui';
import { spacing } from '../../../theme';
import type { Proximity } from '../proximity';

export type ProximityGateProps = {
  visible: boolean;
  result: Proximity | null;
  restaurantName: string;
  isChecking: boolean;
  onRetry: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
};

/** Copy per failure; a blocked permission can only be fixed in Settings. */
function explain(result: Proximity | null, restaurantName: string) {
  if (!result || result.ok) {
    return { title: '', message: '' };
  }
  switch (result.reason) {
    case 'too-far':
      return {
        title: 'You seem to be away from the restaurant',
        message: `You need to be at ${restaurantName} to order to this table.`,
      };
    case 'no-venue-location':
      return {
        title: 'Table ordering unavailable',
        message: `${restaurantName} hasn't set its location yet, so orders to this table can't be confirmed. You can still browse the menu.`,
      };
    case 'denied':
    case 'blocked':
      return {
        title: 'Location needed',
        message: "Allow location so we can confirm you're at the restaurant.",
      };
    default:
      return {
        title: "We couldn't find your location",
        message: 'Turn on location services and try again.',
      };
  }
}

/**
 * Shown when the location check fails. The menu stays browsable behind it;
 * only the table actions wait until the customer is confirmed at the venue.
 */
function ProximityGateBase({
  visible,
  result,
  restaurantName,
  isChecking,
  onRetry,
  onOpenSettings,
  onClose,
}: ProximityGateProps) {
  const { title, message } = explain(result, restaurantName);
  const isBlocked = result && !result.ok && result.reason === 'blocked';
  const canRetry = !(result && !result.ok && result.reason === 'no-venue-location');

  return (
    <SheetModal visible={visible} title={title} onClose={onClose}>
      <View style={styles.body}>
        <AppText variant="body" color="textMuted">
          {message}
        </AppText>
        {isBlocked ? <Button label="Open settings" onPress={onOpenSettings} /> : null}
        {canRetry ? (
          <Button
            label="Try again"
            variant={isBlocked ? 'outline' : 'primary'}
            loading={isChecking}
            onPress={onRetry}
          />
        ) : null}
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingTop: spacing.sm },
});

export const ProximityGate = memo(ProximityGateBase);
