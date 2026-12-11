import Config from 'react-native-config';

import { readTarget } from './target';

/**
 * Build-time configuration — the only place a URL, a credential or the data
 * source is named. Nothing else in the app may hard-code them.
 *
 * The hosts differ between staging and production and come from the env file
 * the build was made with (.env.staging / .env.production); see target.ts.
 */

/** Checked at startup: a build with a missing or mismatched env file stops here. */
const target = readTarget(Config as Record<string, unknown>);

/** 'mock' resolves every request from local fixtures; 'live' hits the backend. */
export type DataSource = 'mock' | 'live';

export const env = {
  /** 'staging' or 'production'. */
  appEnv: target.name,

  dataSource: 'live' as DataSource,

  api: {
    /** Base host for the legacy (non-versioned) endpoints. */
    baseUrl: target.api.baseUrl,
    /** Base host for the v1 endpoints — most of the storefront lives here. */
    v1BaseUrl: target.api.v1BaseUrl,
    /** OrderPlaced: a new order in My orders. */
    ordersHubUrl: target.api.ordersHubUrl,
    /** OrderAccepted and OrderTrackingUpdated: the restaurant's answer and rider tracking. */
    trackingHubUrl: target.api.trackingHubUrl,
    /** Requests are aborted after this, so a dead network fails a screen fast. */
    timeoutMs: 30000,
  },

  /**
   * Per-tenant headers the backend requires on every call. Paste the values
   * the web app ships in its own API client; they identify the store, not a
   * user, so they are configuration rather than a session secret.
   */
  store: {
    hash: 'ya4qiSVBBQo+KIObs6LsQrYzNtCiwk2N',
    authSha: 'N6nC6lddGKKq7q7+HIqbRQ^^',
    authShb: '8ca58187-c02c-4bb1-85bc-8da95a14a2b2',
  },

  /**
   * Dine-in: the table QR codes printed in restaurants.
   *
   * A code is https://<linkHost>/mt?q=<payload> (order.dakarpos.com on
   * staging, orders.buzztill.com in production), where the payload is
   * the table's ids, AES-GCM encrypted under SHA-256(qrKey) — the same scheme
   * and key the web storefront uses, so one printed code serves both clients.
   * The key is not a secret (it ships in the web bundle); being at the table
   * is what the location check is for.
   */
  dineIn: {
    linkHost: target.linkHost,
    linkPath: '/mt',
    qrKey: 'dakarpos-table-qr-v1',
    /** How close the phone must be to the outlet to order to a table. */
    maxDistanceMeters: 550,
    /**
     * Stores now carry coordinates (GetAllStoresWithProducts storeInfo). While
     * false, a store still without them skips the distance check; set true to
     * refuse instead once every store has them.
     */
    requireOutletCoordinates: true,
  },

  /**
   * Whether order-placing calls (SelfCheckout, PostMainSale and the steps
   * after it) reach the backend, and the restaurant's answer comes from the
   * real order hub. ON in development too, for end-to-end testing: every
   * order placed from a dev build is a REAL order at a real restaurant, so
   * test with a test store (e.g. 348). Set to `!__DEV__` to have a dev build
   * answer them itself again (order "DEV", accepted after 5 seconds).
   */
  liveOrders: true,

  /**
   * Where "Contact support" on an order in progress writes to. Empty hides
   * the button, as the web hides its email when VITE_SUPPORT_EMAIL is unset
   * (it is, in production today).
   */
  supportEmail: '',

  /**
   * Which clock a store's opening hours are read on. 'store' is Malta's time
   * wherever the phone is: what customers get. 'device' is the phone's own
   * time, for testing from another time zone (a store open 10:00–23:55 is
   * then open 10:00–23:55 in Pakistan). Dev builds use the phone's time;
   * set 'store' here to test Malta's hours from a dev build.
   */
  openingHours: {
    clock: (__DEV__ ? 'device' : 'store') as 'store' | 'device',
  },

  /** Simulated latency in mock mode, so loading states stay honest. */
  mockLatencyMs: 450,
} as const;

export const isLive = env.dataSource === 'live';
