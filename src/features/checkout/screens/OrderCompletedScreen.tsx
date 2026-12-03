import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import { AppText, Button } from '../../../components/ui';
import { spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppDispatch } from '../../../store/hooks';
import { SuccessMark } from '../../orders/components/SuccessMark';
import { checkoutCleared } from '../checkoutSlice';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The restaurant accepted, the payment and status are posted: done. No tracking yet. */
export function OrderCompletedScreen() {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const { params } = useRoute<RouteProp<RootStackParamList, 'OrderCompleted'>>();

  const done = useCallback(() => {
    dispatch(checkoutCleared());
    navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'HomeTab' } }] });
  }, [dispatch, navigation]);

  return (
    <Screen gutter>
      <View style={styles.centered}>
        <SuccessMark />
        <AppText variant="display" align="center">
          Order completed
        </AppText>
        <AppText variant="body" color="textMuted" align="center">
          {params.merchantName ? `${params.merchantName} accepted your order.` : 'Your order was accepted.'}
        </AppText>
        {params.receiptCode ? (
          <AppText variant="captionStrong" color="textMuted" align="center">
            Order {params.receiptCode}
          </AppText>
        ) : null}
      </View>
      <Button label="Done" style={styles.done} onPress={done} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  done: { marginBottom: spacing.xl },
});
