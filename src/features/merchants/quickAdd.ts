import type { MerchantKind } from '../../types';

/**
 * What a card's "+" does. A restaurant item may be a recipe whose choices
 * (and whether it can be ordered at all) only the product screen knows, so
 * it opens there; a market item has none and goes straight in.
 */
export const quickAddAction = (kind: MerchantKind): 'open-product' | 'add' =>
  kind === 'restaurant' ? 'open-product' : 'add';
