# Transit orders and kitchen tracking, as the web storefront

Reference: the web repo at `E:\Workspace\E-Commerce`:
`src/contexts/OrdersInProgressContext.jsx`, `src/utils/ordersInProgress.js`,
`src/components/CheckoutDrawer.jsx` (placeOrderNow, deliveryBody),
`src/OrdersPage.jsx` (STATUS_MAP, SALE_STATUS_BY_ID, TRACKING_STATUS_BY_ID,
deriveOrderStatus, mapSaleLogToOrder, applyTrackingEvent),
`src/components/OrderTrackingScreen.jsx`.

Decisions (user, 2026-12-21): the transit flow exactly as the web; timeout
5 min and "taking longer" at 3 min (not the web's 15/4); add Notifee for
local notifications; live test at store 348 allowed. Screens follow the
user's three web screenshots: My orders list with status chips and counts,
the "Live order" tracking sheet (Kitchen → Packed → Rider → Done), and the
confirmed screen with all four steps ticked.

## Tasks (each committed on its own)

1. **Transit placing.** `PlaceTransitOrder` ({Sale, Payment, Status,
   OrderType}) replaces PostMainSale + Helper + SaveDelivery at Place order.
   Order key `<siteHash>:T<id>`, receipt `T-<id>`, delivery body kept for
   later. OrderAccepted with transitOrderId gives salesOrderID + receiptCode;
   6 → SaveDelivery (once, failure logged) → payment (paidOnce) → status 6;
   without a sale id: confirmed locally. 11 → post 11 if a sale, else
   rejected locally. Timeout (5 min): timedOut, rejected locally with its own
   toast (web's timeOutOrder). Sales-log catch-up skips transit orders.
2. **Status mapping** (pure, tested): statusFromName, tracking id map,
   sale id map, deriveOrderStatus, order status from a sales log, apply a
   tracking event in place (no refetch), with the reason.
3. **My orders** (image 1): chips All / Preparing / Ready / Out for delivery
   / Delivered / Cancelled with counts; card with mini progress and Track;
   detail with Placed → Preparing → Ready → Out for delivery → Delivered.
4. **Tracking screen** (image 2): Kitchen → Packed → Rider → Done, live.
5. **Confirmed screen** (image 3): all four steps done once confirmed.
6. **Notifee**: a local notification per status change while backgrounded.
7. **Live test**: log hub messages and the four order calls; delivery
   order through Served, a rejection, an item cancel.
