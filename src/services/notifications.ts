import notifee, { AndroidImportance, AuthorizationStatus } from '@notifee/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { toastBus, type ToastMessage } from '../components/ui/toastBus';
import { t } from '../i18n/setup';

/**
 * Order updates for the customer: a toast while the app is open, a phone
 * notification (Notifee) while it is in the background. Notifications only
 * come while the app's JavaScript still runs; there is no push yet.
 */

const CHANNEL_ID = 'orders';

let channel: Promise<string> | null = null;
const ordersChannel = () =>
  (channel ??= notifee.createChannel({
    id: CHANNEL_ID,
    name: t('app.orders.myOrders'),
    importance: AndroidImportance.HIGH,
  }));

/** Asks once for leave to notify (Android 13+, iOS); true when given. */
export async function askNotificationPermission(): Promise<boolean> {
  try {
    const settings = await notifee.requestPermission();
    return settings.authorizationStatus >= AuthorizationStatus.AUTHORIZED;
  } catch {
    return false;
  }
}

async function notify(message: ToastMessage): Promise<void> {
  try {
    const channelId = await ordersChannel();
    await notifee.displayNotification({
      // The same update twice replaces itself rather than stacking.
      id: message.key,
      title: message.title,
      body: message.message,
      android: { channelId, pressAction: { id: 'default' } },
    });
  } catch {
    // A notification that cannot be shown is not worth failing the update for.
  }
}

export type AnnounceDeps = {
  appState: () => AppStateStatus | string | null | undefined;
  toast: (message: ToastMessage) => void;
  notify: (message: ToastMessage) => void;
};

/** A toast while the app is in front; a notification otherwise. */
export function announce(
  message: ToastMessage,
  deps: AnnounceDeps = {
    appState: () => AppState.currentState,
    toast: toastBus.show,
    notify: next => {
      notify(next);
    },
  },
): void {
  if (deps.appState() === 'active') {
    deps.toast(message);
  } else {
    deps.notify(message);
  }
}
