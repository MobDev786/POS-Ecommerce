import React from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';

import { DialogHost } from './components/ui';
import { restoreLanguage } from './i18n';
import { SplashScreen } from './features/splash/SplashScreen';
import { useTableLinks } from './features/dineIn/useTableLinks';
import { RootNavigator } from './navigation/RootNavigator';
import { persistor, store } from './store';

/** Listens for table QR links for as long as the app is up. */
function TableLinkListener() {
  useTableLinks();
  return null;
}

/**
 * Provider order matters: gesture handler and safe-area must wrap everything
 * (the splash needs insets too), the store must wrap the gate, and the
 * navigator must sit inside both so screens can read state on first paint.
 *
 * PersistGate shows the splash until the stored session and basket are back
 * from disk — that is why a returning user never sees onboarding flash by.
 */
export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <Provider store={store}>
          {/* Outside the gate, so a link that launches the app is caught while
              the splash is still up rather than after rehydration. */}
          <TableLinkListener />
          <PersistGate loading={<SplashScreen />} persistor={persistor} onBeforeLift={restoreLanguage}>
            <RootNavigator />
            <DialogHost />
          </PersistGate>
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
