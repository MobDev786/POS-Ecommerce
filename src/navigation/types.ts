import type { NavigatorScreenParams } from '@react-navigation/native';
import type { TableArrival } from '../features/dineIn/dineInSlice';
import type { OrdersFilter } from '../features/orders/orderProgress';
import type {
  CategoryId,
  ChainId,
  MerchantId,
  MerchantKind,
  OrderId,
  ProductId,
  SeatingKind,
} from '../types';

/**
 * The auth routes. They are part of the root stack and presented over the
 * app, because browsing never requires an account — only ordering does.
 */
export type AuthStackParamList = Pick<
  RootStackParamList,
  'Onboarding' | 'SignIn' | 'SignUp' | 'ForgotPassword'
>;

/** Bottom tabs — the four persistent destinations from the design. */
export type MainTabParamList = {
  HomeTab: undefined;
  MarketsTab: undefined;
  /** `filter` selects a filter on arrival; without it the list keeps its own. */
  OrdersTab: { filter?: OrdersFilter } | undefined;
  AccountTab: undefined;
};

/**
 * Every route and its params in one place. Screens read their params through
 * these types, so a renamed route or param fails at compile time rather than
 * silently navigating nowhere.
 */
export type RootStackParamList = {
  Main: NavigatorScreenParams<MainTabParamList>;

  // Account. Presented over whatever the user was doing, so signing in from
  // a basket returns to that basket rather than restarting the app.
  Onboarding: undefined;
  /** `email` prefills the form; `notice` is shown above it (e.g. after sign-up). */
  SignIn: { email?: string; notice?: string } | undefined;
  SignUp: undefined;
  ForgotPassword: undefined;

  // Discovery
  Search: undefined;
  Chains: undefined;
  Chain: { chainId: ChainId };
  MerchantList: { kind: MerchantKind; categoryId?: CategoryId };
  /**
   * `tableArrival` is set when a table link landed here: the screen starts
   * the table session (once siteHash is known) and asks waiter or self checkout.
   */
  Merchant: { merchantId: MerchantId; tableArrival?: TableArrival };

  // Dine-in
  /** Resolves the pending table link; error states live here too. */
  TableLink: undefined;
  TableOrderSent: { tableId: number; restaurantName: string; reference: string };
  PopularItems: { merchantId: MerchantId };
  Product: { merchantId: MerchantId; productId: ProductId };

  // Ordering
  Basket: undefined;
  Checkout: undefined;
  OrderConfirmation: { orderId: OrderId };
  OrderTracking: { orderId: OrderId };
  /** A My orders entry, by CustomerOrder.key. */
  OrderDetail: { orderKey: string };

  // Reservations. Each step carries forward what the previous one collected,
  // so the flow has no hidden shared state and any step can be deep-linked.
  ReservationDateTime: { merchantId: MerchantId };
  ReservationDetails: {
    merchantId: MerchantId;
    date: string;
    time: string;
    guests: number;
    seating: SeatingKind;
  };
  ReservationConfirmed: {
    reservationNumber: string;
    merchantId: MerchantId;
    merchantName?: string;
    date: string;
    time: string;
    guests: number;
    seatingName: string;
  };

  // Account
  Language: undefined;
  Favourites: undefined;
  /** Without an id, a new address. */
  AddressForm: { id?: string };
  /** A delivery order in flight (see features/checkout). */
  /** The orders one Place order created; without keys, every order in progress. */
  WaitingForRestaurant: { keys?: string[] } | undefined;
};

/**
 * Makes `navigation.navigate` fully typed without importing the list
 * everywhere. One stack is mounted for the whole session; the auth routes are
 * part of it.
 */
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
