import { useCheckoutRunner } from '../useCheckoutRunner';

/** Runs (and resumes) a delivery order for the whole app; renders nothing. */
export function CheckoutRunner({ isNavigationReady }: { isNavigationReady: boolean }) {
  useCheckoutRunner(isNavigationReady);
  return null;
}
