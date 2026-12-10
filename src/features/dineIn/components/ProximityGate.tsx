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
  onClose: () => void;
};

/** Copy per failure, as the web words it; a blocked permission can only be fixed in Settings. */
function explain(result: Proximity | null, restaurantName: string) {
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
  // Blocked permission, or only an approximate location: both are fixed in Settings.
  const isBlocked = result && !result.ok && (result.reason === 'blocked' || result.reason === 'imprecise');
  const canRetry = !(result && !result.ok && result.reason === 'no-venue-location');

  return (
    <SheetModal visible={visible} title={title} onClose={onClose}>
      <View style={styles.body}>
        <AppText variant="body" color="textMuted">
          {message}
        </AppText>
        {isBlocked ? <Button label={t('app.dineIn.openSettings')} onPress={onOpenSettings} /> : null}
        {canRetry ? (
          <Button
            label={t('callWaiter.retry')}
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
