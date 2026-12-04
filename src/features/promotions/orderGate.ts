import type { PromotionsStatus } from './promotionEngine';

/**
 * What the order footer shows above Place order. Promotions that are not
 * ready win over an earlier error, so their Retry is never hidden behind a
 * message the user cannot clear.
 */
export function footerNotice(status: PromotionsStatus, error: string | null): 'promotions' | 'error' | 'secure' {
  if (status !== 'ready') {
    return 'promotions';
  }
  return error ? 'error' : 'secure';
}

/**
 * Whether an order that sent the user to sign in should carry on now.
 * Signing in resets the API cache, so it waits for the promotions to load
 * again: an order never goes out without the discounts the backend expects.
 */
export function shouldResumeAfterSignIn(state: {
  awaiting: boolean;
  isFocused: boolean;
  hasSession: boolean;
  status: PromotionsStatus;
}): boolean {
  return state.awaiting && state.isFocused && state.hasSession && state.status === 'ready';
}
