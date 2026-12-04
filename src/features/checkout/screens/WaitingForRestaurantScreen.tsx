import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import { AppText, Badge, Button, Icon } from '../../../components/ui';
import { colors, radii, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { OrderNumberCard } from '../../orders/components/OrderNumberCard';
import { OrderTimeline } from '../../orders/components/OrderTimeline';
import { orderSteps, stageForCheckout } from '../../orders/orderProgress';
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

  const accepted = checkout.phase === 'idle' && checkout.outcome === 'completed';
  if (checkout.phase === 'idle' && !accepted) {
    return <Message title="No order in progress" body="" action={<Button label="Done" onPress={home} />} />;
  }

  const stage = accepted ? 'accepted' : stageForCheckout(checkout);
  const title = accepted
    ? 'Your order was accepted'
    : checkout.phase === 'placing'
      ? 'Placing your order…'
      : checkout.phase === 'cancelling'
        ? 'Cancelling your order…'
        : checkout.phase === 'completing'
          ? 'Finishing your order…'
          : 'Waiting for the restaurant…';
  const body = accepted
    ? `${checkout.merchantName || 'The restaurant'} accepted your order.`
    : "Your order has been sent. We'll confirm it as soon as the restaurant accepts.";

  return (
    <Screen gutter>
      <ScrollView contentContainerStyle={styles.progress} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, accepted && styles.heroDone]}>
          <Icon name={accepted ? 'check' : 'store'} size={40} color={accepted ? colors.success : colors.accent} />
        </View>
        {stage === 'sending' ? null : (
          <Badge
            label={accepted ? 'Order accepted' : 'Order sent'}
            tone={accepted ? 'success' : 'accent'}
            style={styles.badge}
          />
        )}
        <AppText variant="h2" align="center">
          {title}
        </AppText>
        <AppText variant="body" color="textMuted" align="center">
          {body}
        </AppText>
        {checkout.deliveryWarning ? (
          <AppText variant="caption" color="danger" align="center">
            {checkout.deliveryWarning}
          </AppText>
        ) : null}
        <View style={styles.details}>
          <OrderNumberCard receiptCode={checkout.orders[0]?.receiptCode ?? checkout.receiptCode} />
          <OrderTimeline steps={orderSteps(stage)} />
        </View>
        <View style={styles.note}>
          <Icon name="bell" size={16} color={colors.accent} />
          <AppText variant="caption" color="textMuted" style={styles.noteText}>
            You can leave this screen. Your order will appear in My orders.
          </AppText>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button label={accepted ? 'Back to home' : 'Keep browsing'} variant="ghost" onPress={home} />
      </View>
    </Screen>
  );
}

function Message({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: React.ReactNode;
}) {
  return (
    <Screen gutter>
      <View style={styles.centered}>
        <AppText variant="h2" align="center">
          {title}
        </AppText>
        {body ? (
          <AppText variant="body" color="textMuted" align="center">
            {body}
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
  progress: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  hero: {
    width: 96,
    height: 96,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.accentSoft,
  },
  heroDone: { backgroundColor: colors.successSurface, borderColor: colors.success, borderStyle: 'solid' },
  details: { alignSelf: 'stretch', gap: spacing.xl, marginTop: spacing.md },
  badge: { alignSelf: 'center' },
  note: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  noteText: { flex: 1 },
});
