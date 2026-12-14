/**
 * Parts of the app that exist but are not ready to show. Switch one on when
 * its flow is complete.
 */
export const features = {
  /**
   * Saved cards and choosing how to pay: the payment row in the basket's
   * delivery details and "Payment methods" on the Account screen. Off until
   * the whole payment flow is in place.
   */
  payments: false,
} as const;
