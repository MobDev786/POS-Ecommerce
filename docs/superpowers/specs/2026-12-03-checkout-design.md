# Checkout (placing and completing an order) — design

**Status:** for approval · **Branch:** `feature/dine-in-table-ordering` · **Rule from the client:** the mobile flow calls the same APIs, with the same payloads, in the same order as the web app.

## Intent

Today a table order is sent with SelfCheckout, and a delivery order is answered by mock data. This work makes both real, matching the web app: a table order is checked and sent to the table; a delivery order is placed, waits for the restaurant to accept it, and is then completed (or cancelled if rejected). The customer's delivery address and phone, which the restaurant needs, are kept on the phone.

## Decisions taken with you

- Work continues on `feature/dine-in-table-ordering`.
- **Payment UI on hold:** the basket's payment section stays as it is. The flow still makes the web's `AddSalesOrderPayments` call after the restaurant accepts. It records the payment on the order for the POS; nothing is charged in the app.
- **After completion:** an "Order completed" screen, then Home. There is no order tracking (none planned on any side).
- **Promotions, validate only:** `ValidateEcommercePromotions` is called before every order with zero client discounts. Sale lines carry `Promotions: []`, `SalesItemDiscount: 0` and `TotalDiscount: 0`. The web's promotion engine (about 14 rule types) is a later piece of work, once a store with live promotions exists to test against. mc has none (checked live).
- **Addresses live on the phone**, per signed-in user, until a backend address API is confirmed.

## What the backend gives (verified)

- The menu (`GetAllStoresWithProducts`) carries `retailPrice`, `isActiveOnSale` and `totalInventoryCount`, but **no tax fields**. Tax is therefore rate 0 with the default `E_Tax_id`, which is what the app already sends and what the web ends up sending.
- `outletTimings`: per outlet, `timings[]` of `{ day, intervalMinutes, ranges[{ open, close }] }`.
- `GetEcommerceSalePromotionDetails` answers `[ { data: [], msgCode } ]` (an array) for mc.

## Behaviour

### Before placing (both paths)

1. **Signed in.** A guest goes to sign-in or sign-up first. The table path already does this.
2. **Delivery only: an address.** The basket's default address must have `addressLine1` and a valid `recipientPhone`. Valid means it matches `^\+?[\d\s\-().]+$` after trimming, and has 7–15 digits. "Phone missing" and "phone invalid" are separate errors. Without an address, Place order opens the address form.
3. **Fresh menu check.** The store's menu is re-fetched, skipping any cache and paging while `hasMoreProducts` is true. Products are matched by their bare id.
   - The order stops and the customer goes back to the basket with a message when any of these is true:
     - a line's product is missing or `isActiveOnSale` is false;
     - a plain line's or recipe line's price differs from the menu price;
     - the store is closed now according to `outletTimings`.
   - Recipe extra lines are checked for availability only. Their price comes from the recipe, not the menu.
4. **Promotions.** `POST /Storefront/ValidateEcommercePromotions` with each line `{ productId, quantity, siteHash, outletId: enc(outlet), clientDiscount: 0 }` and `clientTotalDiscount: 0`.
   - The order fails when `msgCode` is not success, or when `success === false` or `isValid === false` at the top level or in `data`.
   - The customer sees `data.errors[]` joined, or `msgDescription`.

The basket always belongs to one restaurant, so "one order per store" is always one group. The flow is still written per store, so that holds if that ever changes.

### Sale payload

This is the existing builder, already matched to the web, with recipe fields included. `finalTotal = round2(sum of line subtotals)` (no discount, delivery fee 0). Tax is not added to the total. `UnitPrice` holds the line subtotal, as the web sends it.

### Table order (SelfCheckout)

This path is used when an active table exists and the basket belongs to that table's restaurant (as today). The steps are:
1. Proximity check (kept from earlier).
2. Sign in.
3. Fresh menu check.
4. Validate.
5. `SelfCheckout` (as today).

`{ success: false, message }`, plain or inside `data`, shows `message`. On success the basket is cleared and "Order sent to your table" shows (as today). There is no delivery step, no waiting and no payment.

### Delivery order: place

For the store:
1. Connect to the order hub (see below), **before** anything is placed.
2. `POST /Sell/PostMainSale?sitehash=` with the sale payload.
   - `saleResult = data.result`.
   - `DI_COPY` = the number before `&&` in `saleResult`.
   - Keep `data.receiptCode`.
3. `POST /Sell/PostMainSaleHelper?sitehash=` with the whole PostMainSale `data`, plus the outlet, register, cash register payment and status ids, `BehaviorName: 1` and `DI_COPY`.
   - Its `data.result` is the `salesOrderID`; when it is missing, the order failed.
   - `orderId` = the number before `&&`.
4. `POST /Delivery/SaveDelivery` with the address.
   - Empty fields are sent as `null`, except `recipientName` and `deliveryNotes`, which are sent as `""`. Address `notes` becomes `deliveryNotes`, and `deliveryFee` is 0.
   - A failure here shows a warning only; the order still counts as placed.

Progress is saved on the phone after each step, in a persisted `checkout` slice:
- per store: `siteHash`, `outletId`, `salesOrderID`, `orderId`, `receiptCode`, `total`, `statusId`, `deliveryDone`, `paymentDone` and `statusDone`;
- plus the basket snapshot it was placed from.

A retry skips the steps already done. A failure before the order exists shows the error and a Retry.

### Delivery order: wait for the restaurant

- **Hub:** `https://api.dakarpos.com/hubs/orders` (Microsoft SignalR, no auth, automatic reconnect). It is held by an app-level service, not the screen, so leaving the screen doesn't drop it.
- **Matching `OrderAccepted`:**
  - Ids and status are read in any of the spellings the web accepts.
  - An event is matched to our order by `orderId` and `siteHash`; the siteHash is compared after replacing spaces with `+`.
  - An event that arrives before the order is stored is held, and applied once it is stored.
  - An event for a status we have already posted is our own echo, and is ignored.
- **Statuses:**
  - **11** (rejected): the customer sees "The restaurant couldn't accept your order", then the order is cancelled.
  - **6** (accepted): the order is completed.
  - Other statuses are stored and do nothing else.
- **Waiting screen:** "Waiting for the restaurant…". There is no timeout (the spec defines none). The customer can leave it, and the order keeps waiting.

### Delivery order: complete or cancel

- **Complete** (only after status 6):
  1. `AddSalesOrderPayments` (paymentType 1, amount = the store total). `paymentDone` is saved **immediately**.
  2. `PostMainSaleStatus` with `BehaviorName: 3` and `SalesOrderStatusID = enc(6)`. `statusDone` is saved.

  When both are done, the basket and the saved order are cleared, and "Order completed" shows, then Home. A failure offers Retry, which redoes only what isn't done.
- **Cancel** (status 11): `PostMainSaleStatus` with `enc(11)` and no payment; the saved order is cleared. **My call:** the basket is kept, so the customer can change the order and try again.
- **Restart:**
  - On launch, a saved order resumes. If it was accepted, or its payment had started, completion continues straight away; the app doesn't wait for an event that won't come again. Otherwise the app reconnects and waits.
  - Payment is never sent twice, because `paymentDone` is saved before the status call.

### Addresses

- **Storage:** a list on the phone for each signed-in user, in a persisted slice keyed by user id.
  - Shape: the web's shape (`label`, `recipientName`, `recipientPhone`, `addressLine1`, `addressLine2`, `city`, `postalCode`, `notes`, `latitude`, `longitude`), plus `id` and `isDefault`.
  - Signing out leaves it saved under that user's id, but it is never shown to another user.
  - Reached through a small `addressBook` interface, so a backend API can replace it later.
- **Addresses screen:** the real list. Choosing one makes it the default; you can add, edit and delete.
- **Form:**
  - Fields are trimmed when saved, and the rules above apply.
  - The phone is prefilled from the session's phone when there is one, and the name from the session.
- **Use my location:**
  - GPS through the location library already in the app; the coordinates are stored straight away.
  - Then one OpenStreetMap Nominatim reverse lookup, identified by a generic app name and never by user details.
  - Its fields are mapped as the web maps them. If it fails, the coordinates stay and the rest is typed in.
- **Basket:** the delivery details show the default address. Place order is blocked until it is valid.

## App structure

| Part | Where |
|------|-------|
| New app endpoints (gateway + mock):<br>`checkout/menu-check` (fresh catalogue + verdict)<br>`checkout/validate`<br>`orders/sale` (PostMainSale + Helper)<br>`orders/delivery`<br>`orders/payment`<br>`orders/status` | `services/remote/gateway.ts`, `services/mock/handlers.ts`, `features/checkout/api` |
| Pure rules:<br>menu verdict, opening hours<br>phone and address validation<br>hub event parsing and matching<br>next checkout step | `features/checkout/*.ts`, `features/addresses/*.ts` (tested) |
| Persisted order progress | `features/checkout/checkoutSlice.ts` |
| Hub connection, held for the app | `services/orderHub.ts` (`@microsoft/signalr`, new dependency) |
| Runner that walks the steps and resumes on launch | `features/checkout/useCheckoutRunner.ts`, mounted near `TableResumePrompt` |
| Screens:<br>waiting<br>order completed<br>address form<br>real Addresses list | `features/checkout/screens`, `features/addresses/screens` |

In mock mode, the mock transport answers every step. The hub is replaced by a mock that accepts the order after a few seconds, so the whole flow runs without the backend.

## Testing and live calls

- Unit tests cover every pure rule and the step runner, including the spec's acceptance checks 1–7: events that arrive early, never paying twice after a restart, and stopping on a changed price.
- Device checks run against the **mock** transport.
- The live `GetAllStoresWithProducts`, `GetEcommerceSalePromotionDetails` and `ValidateEcommercePromotions` calls are read-only. They may be called against mc.
- **No live order calls** (SelfCheckout, PostMainSale, SaveDelivery, payments, status) without your explicit go-ahead. They would place a real order at a real restaurant. A live end-to-end run needs a test store and your OK.

## Non-goals

- The promotion engine, and showing discounts.
- Order tracking and `OrderTrackingUpdated`.
- In-app payment UI changes.
- A backend address API.
- Order history from the backend.

## Left to the builder

- Copy beyond the messages named above.
- The waiting and completed screens' layout, built from existing components.
- How `outletTimings` day numbers map to weekdays: read from the web bundle, and tested.
