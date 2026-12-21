/**
 * The web storefront's wording (its locale keys inProgress.*,
 * checkout.scenario.*, checkout.partialFailed, checkout.storeN,
 * checkout.toast.placed*), read through t() each time, so both apps say the
 * same thing in whichever language is chosen.
 */
import { t } from '../../i18n/setup';

/**
 * Adds to `base` a field per key that reads `${prefix}.${key}` each time it
 * is read. Getters, not values: spreading them would fix the language at load.
 */
function strings<K extends string, T extends object = object>(
  prefix: string,
  keys: readonly K[],
  base: T = {} as T,
): T & Readonly<Record<K, string>> {
  for (const key of keys) {
    Object.defineProperty(base, key, {
      get: () => t(`${prefix}.${key}`),
      enumerable: true,
    });
  }
  return base as T & Readonly<Record<K, string>>;
}

const scenario = (name: string) =>
  strings(`checkout.scenario.${name}`, ['badge', 'title', 'text'] as const);

export const IN_PROGRESS = strings(
  'inProgress',
  [
    'title',
    'pillAlert',
    'basketHeading',
    'theRestaurant',
    'justNow',
    'keepShopping',
    'continueShopping',
    'myOrders',
    'slowNote',
    'rejectedNote',
    'attentionNote',
  ] as const,
  {
    count: (count: number) => t('inProgress.count', { count }),
    pill: (count: number) => t('inProgress.pill', { count }),
    items: (count: number) => t('inProgress.items', { count }),
    minutesAgo: (count: number) => t('inProgress.minutesAgo', { count }),
    hoursAgo: (count: number) => t('inProgress.hoursAgo', { count }),
    stage: strings('inProgress.stage', [
      'pending',
      'slow',
      'finalizing',
      'confirmed',
      'rejected',
      'timedOut',
      'attention',
    ] as const),
    actions: strings('inProgress.actions', [
      'retry',
      'reorder',
      'dismiss',
      'track',
      'support',
    ] as const),
    toast: strings(
      'inProgress.toast',
      ['attentionMessage', 'reorderedTitle', 'reorderedMessage'] as const,
      {
        confirmedTitle: (no: string) =>
          t('inProgress.toast.confirmedTitle', { no }),
        confirmedMessage: (store: string) =>
          t('inProgress.toast.confirmedMessage', { store }),
        rejectedTitle: (no: string) =>
          t('inProgress.toast.rejectedTitle', { no }),
        rejectedMessage: (store: string) =>
          t('inProgress.toast.rejectedMessage', { store }),
        timedOutTitle: (no: string) =>
          t('inProgress.toast.timedOutTitle', { no }),
        timedOutMessage: (store: string) =>
          t('inProgress.toast.timedOutMessage', { store }),
        attentionTitle: (no: string) =>
          t('inProgress.toast.attentionTitle', { no }),
      },
    ),
  },
);

export const CHECKOUT = strings(
  'checkout',
  ['genericError', 'phoneMissing', 'phoneInvalid'] as const,
  {
    get placedTitle() {
      return t('checkout.toast.placedTitle');
    },
    get placedMessage() {
      return t('checkout.toast.placedMessage');
    },
    storeN: (n: number) => t('checkout.storeN', { n }),
    partialFailed: (stores: string) => t('checkout.partialFailed', { stores }),
    flow: strings('checkout.flow', [
      'sent',
      'accepted',
      'paid',
      'preparing',
    ] as const),
    scenario: {
      waiting: scenario('waiting'),
      completing: scenario('completing'),
      completed: scenario('completed'),
      cancelled: scenario('cancelled'),
    },
  },
);
