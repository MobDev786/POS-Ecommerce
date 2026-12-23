/**
 * Every remote endpoint the app may call, named once.
 *
 * The backend renamed its `HomePage` controller to `Storefront` (verified
 * against the deployed web storefront's own bundle, which already calls the
 * new paths). This file is why that was a six-line change.
 *
 * Feature code never writes a backend path: it asks the gateway for an
 * app-level resource ("home/feed") and the gateway picks the endpoint here.
 * When the backend renames a route, this file is the only edit.
 */
export const REMOTE = {
  stores: {
    withOutlets: { path: '/Storefront/GetAllStoresWithOutlets', version: 'v1' },
    withProducts: { path: '/Storefront/GetAllStoresWithProducts', version: 'v1' },
    /** The tenant's business types — the source of truth for category ids. */
    businessTypes: { path: '/Storefront/GetBusinessTypes', version: 'v1' },
    /** The home page's dish tiles: item tags with their place and item counts. */
    dishCategories: { path: '/Storefront/GetDishCategories', version: 'v1' },
    /** The outlets with products matching a search: narrows which menus a search loads. */
    searchProducts: { path: '/Storefront/SearchProducts', version: 'v1' },
    /** The outlets with products carrying a tag: narrows which menus a category tag loads. */
    outletsByTag: { path: '/Storefront/GetOutletsByTag', version: 'v1' },
  },
  catalogue: {
    productDetails: { path: '/Product/GetProductCommonDetailsByProductID', version: 'base' },
    ecommerceProducts: { path: '/EcommerceProduct/GetEcommerceProductsList', version: 'v1' },
  },
  auth: {
    login: { path: '/Login/CustomerLogin', version: 'v1' },
    register: { path: '/Login/CustomerRegistration', version: 'v1' },
  },
  /** Table reservations, as the web storefront books them; each takes ?siteHash=. */
  reservations: {
    schedules: { path: '/Reservation/GetReservationSchedules', version: 'v1' },
    bookings: { path: '/Reservation/GetReservations', version: 'v1' },
    create: { path: '/Reservation/CreateReservations', version: 'v1' },
  },
  promotions: {
    /** `/{enc(outlet)}?siteHash=`; answers an array of envelopes. */
    forOutlet: { path: '/Storefront/GetEcommerceSalePromotionDetails', version: 'v1' },
    validate: { path: '/Storefront/ValidateEcommercePromotions', version: 'v1' },
  },
  /** Table QR actions; both take sitehash/tableid/floorid in the query string. */
  products: {
    /** A product's recipe (ingredients, extras); data is null for a plain product. */
    recipe: { path: '/Storefront/GetRecipeByProductID', version: 'v1' },
  },
  dineIn: {
    waiterAlert: { path: '/WaiterCall/WaiterAlert', version: 'v1' },
    selfCheckout: { path: '/Sell/SelfCheckout', version: 'v1' },
  },
  sales: {
    /** Every storefront order: into the store's transit tables, until the POS answers. */
    placeTransit: { path: '/Sell/PlaceTransitOrder', version: 'v1' },
    pay: { path: '/Sell/AddSalesOrderPayments', version: 'v1' },
    setStatus: { path: '/Sell/PostMainSaleStatus', version: 'v1' },
    /** The signed-in customer's orders (My orders). */
    logs: { path: '/Sell/GetSalesLogs', version: 'v1' },
  },
  delivery: {
    /** The address a placed delivery order goes to; no sitehash in the query. */
    save: { path: '/Delivery/SaveDelivery', version: 'v1' },
  },
} as const;

export type RemoteEndpoint = { path: string; version: 'base' | 'v1' };
