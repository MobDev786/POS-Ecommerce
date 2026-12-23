import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { Screen } from '../../../components/layout';
import { AppText, Button, Icon } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, shadows, spacing } from '../../../theme';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { useTabBarMetrics } from '../../../navigation/tabBarMetrics';
import { selectUser, signedOut } from '../../auth/authSlice';
import { useGetCustomerOrdersQuery } from '../../orders/api/ordersApi';
import { liveOrderCount as countLiveOrders } from '../../orders/orderProgress';
import type { RootStackParamList } from '../../../navigation/types';
import { SettingsRow } from '../components/SettingsRow';
import { languageInfo } from '../../../i18n/languages';
import { useFavourites } from '../../favourites/useFavourites';
import { AddressPickerSheet } from '../../addresses/components/AddressPickerSheet';
import { features } from '../../../config/features';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * The account tab.
 *
 * Grouped rows rather than one long list: the groups are what let someone find
 * a setting by category instead of reading every line, and they separate the
 * things that change an order from the things that change the account.
 *
 * A guest sees the same page, not a dead end: a prompt at the top says what
 * signing in would add, and the rows that only mean something with an account
 * (orders, addresses, payment, promo codes, notifications) are left out.
 * Favourites, language and support stay, since they work on the device.
 */
export function AccountScreen() {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<Navigation>();
  const { clearance } = useTabBarMetrics();

  const user = useAppSelector(selectUser);

  const { data: firstPage } = useGetCustomerOrdersQuery(undefined, { skip: !user });
  const orders = firstPage?.orders;
  const liveOrderCount = useMemo(() => countLiveOrders(orders), [orders]);

  const handleSignOut = useCallback(() => dispatch(signedOut()), [dispatch]);
  const goToSignIn = useCallback(() => navigation.navigate('SignIn'), [navigation]);
  const goToOrders = useCallback(
    () => navigation.navigate('Main', { screen: 'OrdersTab' }),
    [navigation],
  );
  const [addressesOpen, setAddressesOpen] = useState(false);
  const goToAddresses = useCallback(() => setAddressesOpen(true), []);
  const closeAddresses = useCallback(() => setAddressesOpen(false), []);
  const goToLanguage = useCallback(() => navigation.navigate('Language'), [navigation]);
  const goToFavourites = useCallback(() => navigation.navigate('Favourites'), [navigation]);
  const { favourites } = useFavourites();
  const { t, i18n } = useTranslation();
  const notYet = useCallback(() => {}, []);

  const initials = user ? `${user.firstName[0]}${user.lastName[0]}`.toUpperCase() : 'G';

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: clearance + spacing.xxl }]}
        showsVerticalScrollIndicator={false}>
        <AppText variant="eyebrow" color="textAccent">
          {t('orders.hero.eyebrow')}
        </AppText>
        <AppText variant="h1" style={styles.title}>
          {user ? user.firstName : t('app.account.guest')}
        </AppText>

        <View style={styles.profile}>
          <View style={styles.avatar}>
            <AppText variant="h2" color="textInverse">
              {initials}
            </AppText>
          </View>
          <View style={styles.identity}>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {user ? `${user.firstName} ${user.lastName}` : t('app.account.browsingAsGuest')}
            </AppText>
            <AppText variant="caption" color="textMuted" numberOfLines={1}>
              {user?.email ?? t('app.account.basketOnDevice')}
            </AppText>
          </View>
        </View>

        {user ? null : (
          <View style={styles.prompt}>
            <View style={styles.promptCopy}>
              <Icon name="bolt" size={16} color={colors.accentPressed} />
              <AppText variant="captionStrong" color="text" style={styles.promptText}>
                {t('app.account.signInPrompt')}
              </AppText>
            </View>
            <Button label={t('headings.login.signIn')} size="md" onPress={goToSignIn} />
          </View>
        )}

        {user ? (
          <Group title={t('app.account.ordersDelivery')}>
            <SettingsRow
              icon="bag"
              label={t('orders.signedOut.label')}
              badgeCount={liveOrderCount}
              onPress={goToOrders}
            />
            <SettingsRow icon="pin" label={t('app.account.addresses')} onPress={goToAddresses} />
            {features.payments ? (
              <SettingsRow icon="card" label={t('app.account.payment')} value="Visa ···· 4421" onPress={notYet} />
            ) : null}
            <SettingsRow icon="gift" label={t('app.account.promoCodes')} last onPress={notYet} />
          </Group>
        ) : null}

        <Group title={t('app.account.preferences')}>
          {user ? (
            <SettingsRow icon="bell" label={t('app.account.notifications')} value={t('app.account.on')} onPress={notYet} />
          ) : null}
          <SettingsRow
            icon="heart"
            label={t('app.account.favourites')}
            value={favourites.length ? String(favourites.length) : undefined}
            onPress={goToFavourites}
          />
          <SettingsRow
            icon="globe"
            label={t('nav.language')}
            value={languageInfo(i18n.language)?.native ?? i18n.language}
            last
            onPress={goToLanguage}
          />
        </Group>

        <Group title={t('app.account.support')}>
          <SettingsRow icon="shield" label={t('app.account.help')} onPress={notYet} />
          <SettingsRow icon="mail" label={t('app.account.contact')} onPress={notYet} />
          <SettingsRow icon="lock" label={t('app.account.privacy')} last onPress={notYet} />
        </Group>

        {user ? (
          <Button
            label={t('app.account.logOut')}
            variant="outline"
            style={styles.signOut}
            onPress={handleSignOut}
          />
        ) : null}

        <AppText variant="caption" color="textMuted" align="center" style={styles.version}>
          Buzztill · v1.0.0
        </AppText>
      </ScrollView>

      <AddressPickerSheet visible={addressesOpen} onClose={closeAddresses} />
    </Screen>
  );
}

/** A titled card of rows. The title sits outside the card, as a label for it. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="eyebrow" color="textMuted" style={styles.groupTitle}>
        {title}
      </AppText>
      <View style={styles.groupCard}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SCREEN_GUTTER, paddingTop: spacing.sm },
  title: { marginTop: spacing.xxs, marginBottom: spacing.lg },

  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: { flex: 1, gap: spacing.xxs },

  prompt: {
    marginTop: spacing.lg,
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.accentSurface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.accentSoft,
  },
  promptCopy: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  promptText: { flex: 1 },

  group: { marginTop: spacing.xl },
  groupTitle: { marginBottom: spacing.sm, marginLeft: spacing.xs },
  groupCard: {
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadows.card,
  },

  signOut: { marginTop: spacing.xl },
  version: { marginTop: spacing.xl },
});
