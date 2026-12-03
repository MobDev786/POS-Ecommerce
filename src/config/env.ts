/**
 * Build-time configuration — the only place a URL, a credential or the data
 * source is named. Nothing else in the app may hard-code them.
 */

/** 'mock' resolves every request from local fixtures; 'live' hits the backend. */
export type DataSource = 'mock' | 'live';

export const env = {
  dataSource: 'live' as DataSource,

  api: {
    /** Base host for the legacy (non-versioned) endpoints. */
    baseUrl: 'https://orderapi.dakarpos.com/api',
    /** Base host for the v1 endpoints — most of the storefront lives here. */
    v1BaseUrl: 'https://orderapi.dakarpos.com/api/v1',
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
   * A code is https://order.dakarpos.com/mt?q=<payload>, where the payload is
   * the table's ids, AES-GCM encrypted under SHA-256(qrKey) — the same scheme
   * and key the web storefront uses, so one printed code serves both clients.
   * The key is not a secret (it ships in the web bundle); being at the table
   * is what the location check is for.
   */
  dineIn: {
    linkHost: 'order.dakarpos.com',
    linkPath: '/mt',
    qrKey: 'dakarpos-table-qr-v1',
    /** How close the phone must be to the outlet to order to a table. */
    maxDistanceMeters: 150,
    /**
     * Outlets carry no coordinates yet. While false, an outlet without them
     * skips the distance check; set true to refuse instead once every outlet
     * has them.
     */
    requireOutletCoordinates: false,
  },

  /**
   * Whether order-placing calls (SelfCheckout, PostMainSale and the steps
   * after it) reach the backend. Off in development: those calls place real
   * orders at real restaurants, so a dev build answers them itself, with
   * everything before them (menu check, validation) still live.
   */
  liveOrders: !__DEV__,

  /** Simulated latency in mock mode, so loading states stay honest. */
  mockLatencyMs: 450,
} as const;

export const isLive = env.dataSource === 'live';
