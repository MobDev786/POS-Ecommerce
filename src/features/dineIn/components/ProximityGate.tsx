import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, SheetModal } from '../../../components/ui';
import { spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import { formatDistance, type Proximity } from '../proximity';

export type ProximityGateProps = {
  visible: boolean;
  result: Proximity | null;
  restaurantName: string;
  isChecking: boolean;
  onRetry: () => void;
  onOpenSettings: () => void;
  /** Leaves the table and keeps the basket, to order it for delivery instead. */
  onSwitchToDelivery: () => void;
  onClose: () => void;
};

/** Copy per failure, as the web words it; a blocked permission can only be fixed in Settings. */
export function proximityCopy(result: Proximity | null, restaurantName: string) {
  if (!result || result.ok) {
    return { title: '', message: '' };
  }
  switch (result.reason) {
    case 'too-far':
      return {
        title: t('venueCheck.farTitle'),
        message: t('venueCheck.farMessage', { distance: formatDistance(result.distanceMeters) }),
      };
    case 'no-venue-location':
      return {
        title: t('app.dineIn.noVenueTitle'),
        message: t('app.dineIn.noVenueMessage', { restaurant: restaurantName }),
      };
    case 'denied':
    case 'blocked':
      return { title: t('venueCheck.deniedTitle'), message: t('app.dineIn.deniedMessage') };
    case 'timeout':
      return { title: t('venueCheck.unavailableTitle'), message: t('app.dineIn.timeoutMessage') };
    case 'imprecise':
      return { title: t('venueCheck.unavailableTitle'), message: t('app.dineIn.impreciseMessage') };
    default:
      return { title: t('venueCheck.unavailableTitle'), message: t('venueCheck.unavailableMessage') };
  }
}

export type ProximityActionsProps = {
  result: Proximity | null;
  isChecking: boolean;
  onRetry: () => void;
  onOpenSettings: () => void;
  onSwitchToDelivery: () => void;
};

/** Settings (when only Settings can fix it), Try again, and Switch to delivery. */
export function ProximityActions({
  result,
  isChecking,
  onRetry,
  onOpenSettings,
  onSwitchToDelivery,
}: ProximityActionsProps) {
  // Blocked permission, or only an approximate location: both are fixed in Settings.
  const isBlocked = result && !result.ok && (result.reason === 'blocked' || result.reason === 'imprecise');
  const canRetry = !(result && !result.ok && result.reason === 'no-venue-location');
  return (
    <>
      {isBlocked ? <Button label={t('app.dineIn.openSettings')} onPress={onOpenSettings} /> : null}
      {canRetry ? (
        <Button
          label={t('callWaiter.retry')}
          variant={isBlocked ? 'outline' : 'primary'}
          loading={isChecking}
          onPress={onRetry}
        />
      ) : null}
      <Button label={t('app.dineIn.switchToDelivery')} variant="ghost" onPress={onSwitchToDelivery} />
    </>
  );
}

/**
 * Shown when the location check fails. The menu stays browsable behind it;
 * adding to the basket, the basket and the waiter wait until the customer is
 * confirmed at the venue, or they switch to delivery.
 */
function ProximityGateBase({
  visible,
  result,
  restaurantName,
  isChecking,
  onRetry,
  onOpenSettings,
  onSwitchToDelivery,
  onClose,
}: ProximityGateProps) {
  const { title, message } = proximityCopy(result, restaurantName);

  return (
    <SheetModal visible={visible} title={title} onClose={onClose}>
      <View style={styles.body}>
        <AppText variant="body" color="textMuted">
          {message}
        </AppText>
        <ProximityActions
          result={result}
          isChecking={isChecking}
          onRetry={onRetry}
          onOpenSettings={onOpenSettings}
          onSwitchToDelivery={onSwitchToDelivery}
        />
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingTop: spacing.sm },
});

export const ProximityGate = memo(ProximityGateBase);
