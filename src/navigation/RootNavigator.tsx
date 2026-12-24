import React, { useRef, useState } from 'react';
import { NavigationContainer, DefaultTheme, type NavigationState, type Theme } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { DialogHost } from '../components/ui';
import { colors } from '../theme';
import { MainTabNavigator } from './MainTabNavigator';
import type { RootStackParamList } from './types';
import { navigationRef } from './navigationRef';
import { DineInLinkRouter } from '../features/dineIn/DineInLinkRouter';
import { CategoryLinkRouter } from '../features/home/CategoryLinkRouter';
import { TableResumePrompt } from '../features/dineIn/components/TableResumePrompt';
import { WaitingForRestaurantScreen } from '../features/checkout/screens/WaitingForRestaurantScreen';
import { TableLinkScreen } from '../features/dineIn/screens/TableLinkScreen';
import { TableOrderSentScreen } from '../features/dineIn/screens/TableOrderSentScreen';

import { PlaceholderScreen } from '../components/layout/PlaceholderScreen';
import { OnboardingScreen } from '../features/auth/screens/OnboardingScreen';
import { SignInScreen } from '../features/auth/screens/SignInScreen';
import { SignUpScreen } from '../features/auth/screens/SignUpScreen';

import { ChainScreen } from '../features/merchants/screens/ChainScreen';
import { ChainsScreen } from '../features/merchants/screens/ChainsScreen';
import { MerchantScreen } from '../features/merchants/screens/MerchantScreen';
import { PopularItemsScreen } from '../features/merchants/screens/PopularItemsScreen';
import { MerchantListScreen } from '../features/merchants/screens/MerchantListScreen';
import { ProductScreen } from '../features/merchants/screens/ProductScreen';
import { VoiceOrderScreen } from '../features/voiceOrder/screens/VoiceOrderScreen';
import { SearchScreen } from '../features/search/screens/SearchScreen';
import { LanguageScreen } from '../features/account/screens/LanguageScreen';
import { AddressFormScreen } from '../features/addresses/screens/AddressFormScreen';
import { FavouritesScreen } from '../features/favourites/screens/FavouritesScreen';
import { BasketScreen } from '../features/basket/screens/BasketScreen';
import { OrderRunnerProvider } from '../features/ordersInProgress/OrderRunnerProvider';
import { KitchenUpdates } from '../features/orders/KitchenUpdates';
import { OfflineBanner } from '../features/network/OfflineBanner';
import { ToastHost } from '../components/ui/ToastHost';
import { CheckoutScreen } from '../features/orders/screens/CheckoutScreen';
import { OrderConfirmationScreen } from '../features/orders/screens/OrderConfirmationScreen';
import { OrderDetailScreen } from '../features/orders/screens/OrderDetailScreen';
import { LiveOrderScreen } from '../features/orders/screens/LiveOrderScreen';
import { OrderTrackingScreen } from '../features/orders/screens/OrderTrackingScreen';
import { ReservationScreen } from '../features/reservations/screens/ReservationScreen';
import { ReservationPendingScreen } from '../features/reservations/screens/ReservationPendingScreen';
import { ReservationCatchUp } from '../features/reservations/reservationWatch';
import { ReservationConfirmedScreen } from '../features/reservations/screens/ReservationConfirmedScreen';
import { t } from '../i18n/setup';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** Navigation's own theme, driven by the same design tokens as the app. */
const navigationTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
};

const ForgotPasswordScreen = () => (
  <PlaceholderScreen
    title={t('app.common.resetTitle')}
    note={t('app.common.resetNote')}
  />
);

/**
 * One stack for the whole session.
 *
 * The app opens straight onto the feed: browsing a storefront needs no
 * account, so there is no signed-out world to swap in. Signing in is a sheet
 * raised over whatever the user was doing — and dismissed back to it — which
 * is also why signing out leaves them where they are instead of ejecting them
 * to a welcome screen.
 */
export function RootNavigator() {
  const [isReady, setIsReady] = useState(false);
  // A new language remounts the screens so every string follows it; the
  // navigation state is handed back, so the customer stays where they were.
  const { i18n } = useTranslation();
  const navigationState = useRef<NavigationState | undefined>(undefined);

  return (
    // One listener for the whole app finishes every order in progress.
    <OrderRunnerProvider>
      <KitchenUpdates />
      <NavigationContainer
        key={i18n.language}
        ref={navigationRef}
        theme={navigationTheme}
        initialState={navigationState.current}
        onStateChange={state => {
          navigationState.current = state;
        }}
        onReady={() => setIsReady(true)}>
        <AppStack />
        <DineInLinkRouter isNavigationReady={isReady} />
        <CategoryLinkRouter isNavigationReady={isReady} />
        <TableResumePrompt isNavigationReady={isReady} />
      </NavigationContainer>
      <ToastHost />
      <OfflineBanner />
      <ReservationCatchUp />
    </OrderRunnerProvider>
  );
}

/**
 * A native modal screen gets its own DialogHost: on iOS the app root cannot
 * present a dialog while a modal screen is up (see dialogStore).
 */
function withDialogs({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <DialogHost />
    </>
  );
}

function AppStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        // Native stack animations run on the UI thread — no JS-driven jank.
        animation: 'slide_from_right',
      }}>
      <Stack.Screen name="Main" component={MainTabNavigator} />

      <Stack.Group screenOptions={{ presentation: 'modal', animation: 'slide_from_bottom' }} screenLayout={withDialogs}>
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="SignIn" component={SignInScreen} />
        <Stack.Screen name="SignUp" component={SignUpScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      </Stack.Group>

      <Stack.Screen
        name="Search"
        component={SearchScreen}
        // No slide: the search field should feel like it was already there.
        options={{ animation: 'fade' }}
      />
      <Stack.Screen name="Chains" component={ChainsScreen} />
      <Stack.Screen name="Chain" component={ChainScreen} />
      <Stack.Screen name="MerchantList" component={MerchantListScreen} />
      <Stack.Screen name="Merchant" component={MerchantScreen} />
      <Stack.Screen name="PopularItems" component={PopularItemsScreen} />
      <Stack.Screen
        name="VoiceOrder"
        component={VoiceOrderScreen}
        options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
      />
      <Stack.Screen
        name="Product"
        component={ProductScreen}
        layout={withDialogs}
        options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
      />

      <Stack.Screen
        name="TableLink"
        component={TableLinkScreen}
        options={{ animation: 'fade', gestureEnabled: false }}
      />
      <Stack.Screen
        name="TableOrderSent"
        component={TableOrderSentScreen}
        options={{ gestureEnabled: false, animation: 'fade' }}
      />

      <Stack.Screen name="Basket" component={BasketScreen} />
      <Stack.Screen
        name="WaitingForRestaurant"
        component={WaitingForRestaurantScreen}
        options={{ animation: 'fade' }}
      />
      <Stack.Screen
        name="Checkout"
        component={CheckoutScreen}
        // No back gesture mid-payment: leaving would strand a placed order.
        options={{ gestureEnabled: false, animation: 'fade' }}
      />
      <Stack.Screen
        name="OrderConfirmation"
        component={OrderConfirmationScreen}
        options={{ gestureEnabled: false, animation: 'fade' }}
      />
      <Stack.Screen name="OrderTracking" component={OrderTrackingScreen} />
      <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
      <Stack.Screen name="LiveOrder" component={LiveOrderScreen} />

      <Stack.Screen name="Reservation" component={ReservationScreen} />
      <Stack.Screen name="ReservationPending" component={ReservationPendingScreen} options={{ gestureEnabled: false }} />
      <Stack.Screen
        name="ReservationConfirmed"
        component={ReservationConfirmedScreen}
        options={{ gestureEnabled: false, animation: 'fade' }}
      />

      <Stack.Screen
        name="Language"
        component={LanguageScreen}
        layout={withDialogs}
        options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
      />
      <Stack.Screen name="Favourites" component={FavouritesScreen} />
      <Stack.Screen
        name="AddressForm"
        component={AddressFormScreen}
        layout={withDialogs}
        options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
      />
    </Stack.Navigator>
  );
}
