/** Types for the web's promotion engine (webEngine.js), as the app calls it. */

export type EngineCartItem = {
  qty: number;
  product: {
    id: string;
    productId: string;
    basePrice: number;
    name: string;
    categoryID?: string | null;
  };
};

export type EngineLineResult = {
  id: string;
  name: string;
  /** Euros, rounded to cents. */
  amount: number;
  discountPercentage?: number;
  promotionAllocations?: { id: string; name: string; amount: number }[];
  hasMultiplePromotions?: boolean;
};

/** mapCartForPromotions */
export function w4(items: EngineCartItem[]): unknown[];

/** buildGenericCartPromotionMap */
export function k4(
  lines: unknown[],
  promotions: readonly unknown[],
  options: { selectedOutlet: { id: string | number }; getIsTaxExclusive: boolean },
): Record<string, EngineLineResult>;
