import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import { AppText, Button } from '../../../components/ui';
import { spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { SuccessMark } from '../../orders/components/SuccessMark';
import { tableOrderDoneState } from '../tableCheckout';
import { t } from '../../../i18n/setup';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The end of a self-checkout order: it reached the restaurant. */
export function TableOrderSentScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'TableOrderSent'>>();

  const done = useCallback(
    () => navigation.reset(tableOrderDoneState()),
    [navigation],
  );

  return (
    <Screen gutter>
      <View style={styles.centered}>
        <SuccessMark />
        <AppText variant="display" align="center">
          {t('app.dineIn.orderSentTitle', { table: params.tableId })}
        </AppText>
        <AppText variant="body" color="textMuted" align="center">
          {t('app.dineIn.orderSentMessage', { restaurant: params.restaurantName })}
        </AppText>
        {params.reference ? (
          <AppText variant="captionStrong" color="textMuted" align="center">
            {t('app.dineIn.orderReference', { reference: params.reference })}
          </AppText>
        ) : null}
      </View>
      <Button label={t('checkout.done')} style={styles.done} onPress={done} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  done: { marginBottom: spacing.xl },
});
