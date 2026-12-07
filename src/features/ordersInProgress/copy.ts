/**
 * The web storefront's English wording (its en locale: inProgress.*,
 * checkout.scenario.*, checkout.partialFailed, checkout.storeN,
 * checkout.toast.placed*), word for word, so both apps say the same thing.
 */

const plural = (count: number, one: string, other: string) => (count === 1 ? one : other).replace('{{count}}', String(count));

export const IN_PROGRESS = {
  title: 'Orders in progress',
  count: (count: number) => plural(count, '{{count}} order', '{{count}} orders'),
  pill: (count: number) => plural(count, '{{count}} order in progress', '{{count}} orders in progress'),
  pillAlert: 'Order update · tap to see',
  basketHeading: 'Your basket · not ordered yet',
  theRestaurant: 'The restaurant',
  items: (count: number) => plural(count, '{{count}} item', '{{count}} items'),
  justNow: 'sent just now',
  minutesAgo: (count: number) => plural(count, 'sent {{count}} min ago', 'sent {{count}} min ago'),
  hoursAgo: (count: number) => plural(count, 'sent {{count}} hour ago', 'sent {{count}} hours ago'),
  keepShopping: "No need to wait here. Keep shopping, we'll let you know when the restaurant answers.",
  continueShopping: 'Continue shopping',
  myOrders: 'Go to my orders',
  slowNote: 'This is taking longer than usual. You can keep shopping, or contact us if you need help.',
  rejectedNote: 'Nothing was charged. You can put the items back in your basket and try again.',
  attentionNote: "We couldn't finish this order. Tap Retry, or contact us.",
  stage: {
    pending: 'Waiting for the restaurant',
    slow: 'Still waiting for the restaurant',
    finalizing: 'Accepted · confirming payment',
    confirmed: 'Confirmed · being prepared',
    rejected: 'Not accepted',
    attention: 'Needs attention',
  },
  actions: {
    retry: 'Retry',
    reorder: 'Add items to basket',
    dismiss: 'Dismiss',
    track: 'Track order',
    support: 'Contact support',
  },
  toast: {
    confirmedTitle: (no: string) => `Order #${no} confirmed`,
    confirmedMessage: (store: string) => `${store} accepted your order and is preparing it.`,
    rejectedTitle: (no: string) => `Order #${no} not accepted`,
    rejectedMessage: (store: string) =>
      `${store} couldn't accept it. Nothing was charged and your basket is unchanged.`,
    attentionTitle: (no: string) => `Order #${no} needs attention`,
    attentionMessage: "We couldn't finish it. Open your basket to retry.",
    reorderedTitle: 'Added to your basket',
    reorderedMessage: 'Check the items and place the order again.',
  },
} as const;

export const CHECKOUT = {
  placedTitle: 'Order placed',
  placedMessage: 'Waiting for the restaurant. You can keep shopping.',
  storeN: (n: number) => `Store ${n}`,
  partialFailed: (stores: string) =>
    `Some of your orders were placed, but others failed: ${stores}. Nothing has been charged for those. Tap retry to place the remaining ones.`,
  genericError: 'Something went wrong. Please try again.',
  phoneMissing: 'Please add a phone number so the restaurant and rider can reach you.',
  phoneInvalid: 'Please enter a valid phone number (digits only, with an optional +, 7 to 15 digits).',
  flow: { sent: 'Order sent', accepted: 'Restaurant accepts', paid: 'Payment confirmed', preparing: 'Being prepared' },
  scenario: {
    waiting: {
      badge: 'Order sent',
      title: 'Waiting for the restaurant…',
      text: "Your order has been sent. We'll confirm it as soon as the restaurant accepts.",
    },
    completing: {
      badge: 'Accepted',
      title: 'Finalizing your order…',
      text: "The restaurant accepted your order. We're confirming your payment.",
    },
    completed: {
      badge: 'Order confirmed',
      title: "You're all set!",
      text: 'Your order is confirmed and the kitchen is preparing it now.',
    },
    cancelled: {
      badge: 'Not accepted',
      title: 'Order cancelled',
      text: "The restaurant couldn't accept your order. Nothing was charged.",
    },
  },
} as const;
