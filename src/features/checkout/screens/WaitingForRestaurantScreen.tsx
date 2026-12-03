import React, { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import { AppText, Button } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { selectBasket } from '../../basket/basketSlice';
import { checkoutCleared, phaseChanged, selectCheckout } from '../checkoutSlice';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * A delivery order between Place order and the restaurant's answer. The
 * order runs on without this screen (see useCheckoutRunner), so leaving it
 * is fine; it is where a rejection or a failure is shown.
 */
export function WaitingForRestaurantScreen() {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const checkout = useAppSelector(selectCheckout);
  const restaurant = useAppSelector(selectBasket).merchantName ?? 'The restaurant';

  const home = useCallback(
    () => navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'HomeTab' } }] }),
    [navigation],
  );
  const backToBasket = useCallback(() => {
    dispatch(checkoutCleared());
    navigation.reset({
      index: 1,
      routes: [{ name: 'Main', params: { screen: 'HomeTab' } }, { name: 'Basket' }],
    });
  }, [dispatch, navigation]);
  const retry = useCallback(() => dispatch(phaseChanged('placing')), [dispatch]);

  if (checkout.outcome === 'rejected') {
    return (
      <Message
        title="The restaurant couldn't accept your order"
        body="Your order was cancelled and nothing was charged. Your basket is still here if you'd like to change it and try again."
        action={<Button label="Back to basket" onPress={backToBasket} />}
      />
    );
  }

  if (checkout.phase === 'failed') {
    return (
      <Message
        title="We couldn't finish your order"
        body={checkout.error ?? 'Something went wrong. Please try again.'}
        action={
          <View style={styles.actions}>
            <Button label="Retry" onPress={retry} />
            <Button label="Close" variant="ghost" onPress={home} />
          </View>
        }
      />
    );
  }

  if (checkout.phase === 'idle') {
    return <Message title="No order in progress" body="" action={<Button label="Done" onPress={home} />} />;
  }

  const title =
    checkout.phase === 'placing'
      ? 'Placing your order…'
      : checkout.phase === 'cancelling'
        ? 'Cancelling your order…'
        : checkout.phase === 'completing'
          ? 'Finishing your order…'
          : 'Waiting for the restaurant…';

  return (
    <Message
      busy
      title={title}
      body={
        checkout.phase === 'waiting'
          ? `${restaurant} has your order. We'll let you know as soon as they accept it.`
          : 'Hold tight, this only takes a moment.'
      }
      warning={checkout.deliveryWarning}
      action={<Button label="Keep browsing" variant="ghost" onPress={home} />}
    />
  );
}

function Message({
  title,
  body,
  action,
  busy = false,
  warning,
}: {
  title: string;
  body: string;
  action: React.ReactNode;
  busy?: boolean;
  warning?: string;
}) {
  return (
    <Screen gutter>
      <View style={styles.centered}>
        {busy ? <ActivityIndicator size="large" color={colors.primary} /> : null}
        <AppText variant="h2" align="center">
          {title}
        </AppText>
        {body ? (
          <AppText variant="body" color="textMuted" align="center">
            {body}
          </AppText>
        ) : null}
        {warning ? (
          <AppText variant="caption" color="danger" align="center">
            {warning}
          </AppText>
        ) : null}
      </View>
      <View style={styles.footer}>{action}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  footer: { marginBottom: spacing.xl },
  actions: { gap: spacing.sm },
});
