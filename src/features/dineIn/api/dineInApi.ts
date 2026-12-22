import { apiSlice } from '../../../services/api';
import type { PromotionMap } from '../../promotions/promotionEngine';
import type { ResolvedRestaurant } from '../../../services/remote/mappers/dineIn';
import type { BasketLine } from '../../basket/basketSlice';
import type { TableSession } from '../dineInSlice';
import type { TableLink } from '../tableLink';
import type { Money } from '../../../utils/format';

export type WaiterAlertRequest = Pick<TableSession, 'siteHash' | 'tableId' | 'floorId' | 'outletId'>;

export type SendTableOrderRequest = {
  table: TableSession;
  lines: readonly BasketLine[];
  /** Each line's discount, as validated. */
  discounts?: PromotionMap;
};

/**
 * What the restaurant called the order, when it says (may be empty), and the
 * total that was sent, in cents.
 */
export type TableOrderResult = {
  reference: string;
  total?: Money;
  /** The id the restaurant's answer names, to follow it; null or absent when SelfCheckout gave none. */
  transitOrderId?: number | null;
  /** The table as the POS names it ("5969", from SelfCheckout's "Table 5969"); absent when it gave none. */
  tableNumber?: string;
  /** The sale's tax in euros, as its payload has it, for the order kept on the phone. */
  tax?: number;
};

/**
 * Dine-in endpoints. Like every feature api, these name app-level resources;
 * the gateway (live) or the mock handlers decide how they are answered.
 */
export const dineInApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    /** Step A: which restaurant and branch a table link means. */
    resolveTableLink: builder.query<ResolvedRestaurant, TableLink>({
      query: link => ({ url: 'dine-in/resolve', method: 'POST', body: { link } }),
    }),

    callWaiter: builder.mutation<{ sent: true }, WaiterAlertRequest>({
      query: body => ({ url: 'dine-in/waiter-alert', method: 'POST', body }),
    }),

    sendTableOrder: builder.mutation<TableOrderResult, SendTableOrderRequest>({
      query: body => ({ url: 'dine-in/self-checkout', method: 'POST', body }),
    }),
  }),
});

export const { useResolveTableLinkQuery, useCallWaiterMutation, useSendTableOrderMutation } =
  dineInApi;
