import React, { useCallback, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import { AppText, Button, Icon } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import type { RootStackParamList } from '../../../navigation/types';
import { guestSessionStarted, selectIsAuthenticated } from '../../auth/authSlice';
import { useResolveTableLinkQuery } from '../api/dineInApi';
import { linkHandled, selectPendingLink, tableEnded } from '../dineInSlice';
import { seatKey, tableEntered } from '../welcomeSeen';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const BROKEN = 'This link is invalid or has expired.';
const MISSING_STORE = 'This restaurant link is missing a storehash or storeid.';
const NOT_FOUND = "We couldn't find the restaurant for this link. It may be old or mistyped.";

/**
 * Where every table link lands first.
 *
 * It resolves the link to a restaurant (Step A), seats a first-time user as a
 * guest, and hands over to the restaurant screen — or explains, in the web
 * storefront's words, why it cannot.
 */
export function TableLinkScreen() {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const pending = useAppSelector(selectPendingLink);
  const isAuthenticated = useAppSelector(selectIsAuthenticated);

  const link = pending && (pending.kind === 'table' || pending.kind === 'store') ? pending : null;
  const resolve = useResolveTableLinkQuery(link?.link ?? (undefined as never), { skip: !link });

  const goHome = useCallback(() => {
    dispatch(linkHandled());
    navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'HomeTab' } }] });
  }, [dispatch, navigation]);

  useEffect(() => {
    if (!link || !resolve.data) {
      return;
    }
    const restaurant = resolve.data;

    if (!isAuthenticated) {
      dispatch(guestSessionStarted());
    }

    if (link.kind === 'store') {
      // A link without a table opens the restaurant normally and ends any table.
      dispatch(tableEnded());
      navigation.replace('Merchant', { merchantId: restaurant.merchantId });
    } else {
      // A fresh entry: the welcome opens for this table again.
      tableEntered(
        seatKey({
          merchantId: restaurant.merchantId,
          floorId: link.link.floorId,
          tableId: link.link.tableId,
        }),
      );
      navigation.replace('Merchant', {
        merchantId: restaurant.merchantId,
        tableArrival: {
          tableId: link.link.tableId,
          floorId: link.link.floorId,
          storeRequestID: restaurant.storeRequestID,
          outletId: restaurant.outletId,
          businessTypeId: restaurant.businessTypeId,
          merchantId: restaurant.merchantId,
          restaurantName: restaurant.restaurantName,
          coordinates: restaurant.coordinates,
        },
      });
    }
    dispatch(linkHandled());
  }, [link, resolve.data, isAuthenticated, dispatch, navigation]);

  let message: string | null = null;
  if (pending?.kind === 'broken') {
    message = BROKEN;
  } else if (pending?.kind === 'missing-store') {
    message = MISSING_STORE;
  } else if (resolve.isError) {
    const error = resolve.error as { message?: string } | undefined;
    message = error?.message || NOT_FOUND;
  }

  if (message) {
    return (
      <Screen gutter>
        <View style={styles.centered}>
          <View style={styles.badge}>
            <Icon name="close" size={22} color={colors.danger} />
          </View>
          <AppText variant="h2" align="center">
            {pending?.kind === 'broken' ? 'Broken link' : "Can't open this table"}
          </AppText>
          <AppText variant="body" color="textMuted" align="center">
            {message}
          </AppText>
          <Button label="Go home" fullWidth={false} style={styles.action} onPress={goHome} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen gutter>
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
        <AppText variant="bodyStrong" align="center">
          Finding the restaurant…
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSurface,
  },
  action: { marginTop: spacing.sm },
});
