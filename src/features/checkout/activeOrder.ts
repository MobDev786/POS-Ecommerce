import type { CheckoutState } from './checkoutSlice';

export type ActiveOrderCard = {
  state: 'waiting' | 'accepted' | 'rejected' | 'failed';
  title: string;
  subtitle: string;
  /** Only an order the restaurant has answered can be put away. */
  dismissible: boolean;
};

/**
 * The home screen's card for the latest delivery order: from Place order
 * until the restaurant answers, then the answer until it is dismissed or the
 * next order replaces it.
 */
export function activeOrderCard(checkout: CheckoutState): ActiveOrderCard | null {
  const merchant = checkout.merchantName || 'The restaurant';
  const receipt = checkout.orders[0]?.receiptCode ?? checkout.receiptCode;
  const withMerchant = (detail?: string) => (detail ? `${merchant} · ${detail}` : merchant);
  const number = withMerchant(receipt ? `Order #${receipt}` : undefined);
  const rejected = (dismissible: boolean): ActiveOrderCard => ({
    state: 'rejected',
    title: "Order couldn't be accepted",
    subtitle: withMerchant('Nothing was charged'),
    dismissible,
  });

  switch (checkout.phase) {
    case 'idle':
      if (checkout.outcome === 'completed') {
        return { state: 'accepted', title: 'Order accepted', subtitle: number, dismissible: true };
      }
      return checkout.outcome === 'rejected' ? rejected(true) : null;
    case 'failed':
      return { state: 'failed', title: "We couldn't finish your order", subtitle: 'Tap to try again', dismissible: false };
    case 'cancelling':
      return rejected(false);
    case 'placing':
      if (!receipt) {
        return { state: 'waiting', title: 'Sending your order', subtitle: merchant, dismissible: false };
      }
  }
  return { state: 'waiting', title: 'Waiting for the restaurant', subtitle: number, dismissible: false };
}
