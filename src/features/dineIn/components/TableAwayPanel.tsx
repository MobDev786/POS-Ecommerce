import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '../../../components/ui';
import { useAppDispatch } from '../../../store/hooks';
import { colors, spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import { tableEnded, type TableSession } from '../dineInSlice';
import { useProximityCheck } from '../useProximityCheck';
import { ProximityActions, proximityCopy } from './ProximityGate';

/**
 * In place of a table basket while the customer is not confirmed at the
 * restaurant: it checks where they are, and once they are there the basket
 * shows. Until then: Try again, or switch to delivery, which keeps the basket.
 */
export function TableAwayPanel({ table }: { table: TableSession }) {
  const dispatch = useAppDispatch();
  const proximity = useProximityCheck(table.coordinates);
  const checking = proximity.status === 'checking';
  const { title, message } = proximityCopy(proximity.result, table.restaurantName);

  return (
    <View style={styles.panel}>
      {checking && !proximity.result ? (
        <>
          <ActivityIndicator color={colors.textAccent} />
          <AppText variant="body" color="textMuted" align="center">
            {t('venueCheck.checking')}
          </AppText>
        </>
      ) : (
        <>
          <AppText variant="h2" align="center">
            {title}
          </AppText>
          <AppText variant="body" color="textMuted" align="center">
            {message}
          </AppText>
          <ProximityActions
            result={proximity.result}
            isChecking={checking}
            onRetry={proximity.retry}
            onOpenSettings={proximity.openSettings}
            onSwitchToDelivery={() => dispatch(tableEnded())}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flexGrow: 1, justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
});
