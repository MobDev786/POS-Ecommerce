# Multi-store basket and orders in progress (mobile, matching the web)

**Status:** for approval · **Date:** 2026-12-07 · **Branch:** feature/dine-in-table-ordering

## Why

The web storefront now lets a customer order from several stores in one go and keep
shopping while earlier orders wait for the restaurant. We are going live, and both
clients must behave the same and use the backend the same way. Same API, same hub;
only the mobile client changes.

The source of truth for every behaviour below is the **live web bundle**
(`order.dakarpos.com/assets/index-C4iQTaID.js`, read on 2026-12-07) plus the
written brief the user pasted. Where they differ, the bundle wins, and the
difference is noted.

## Goals

- One basket that holds lines from any number of stores. Place order makes one
  sale per store.
- Each placed store order becomes an immutable "order in progress". Its lines
  leave the basket right away; the customer can keep shopping and place more.
- One app-wide listener finishes each order independently: pay and post on 6,
  post only on 11. It never touches the basket.
- Orders in progress survive restarts. A payment is never made twice.
- A partial failure keeps the failed stores' lines, and retry sends only those.
- The web's UI and its wording: the list, the pill, the post-order screen and
  the toasts.

## Non-goals

- Finishing orders placed on another device (web ↔ mobile). Both apps show each
  other's orders in My orders. Finishing on the server is a backend request (see
  Risks).
- Local push notifications (they need a native library and a permission prompt).
  Toasts are in-app only.
- An i18n library. Mobile strings stay plain English, copied verbatim from the
  web's `en` strings.
- The web's toast sounds.

## Anti-goals

- Any path where the hub listener, payment or status code reads or writes the
  basket.
- Any sale, payment or status call that uses another store's siteHash or outlet,
  or another order's amount.
- A second payment for one order, through a restart, a reconnect or a duplicate
  event.

## Approaches

1. **Chosen: a full multi-store basket, as on the web.**
   The user chose this ("so both mobile and web are on the same page").
2. One store per basket, with orders in progress only. Smaller, but the basket
   behaves differently from the web. Rejected by the user.

Implementation shape:

- **Chosen:** a new `ordersInProgress` slice plus a pure module, mirroring the
  web's provider. It replaces `checkoutSlice` and the step runner.
- **Rejected:** stretching the current single-checkout slice. That slice moves
  all orders together, which is the behaviour being removed.

## What the web does (read from the bundle) and how mobile matches it

### Basket

- The web cart is a flat map of lines. Each line's product carries `siteHash`,
  `outletID` and `storeName`. Adding from another store never clears the basket
  and never prompts.
- **Mobile:**
  - `BasketLine` gains `merchantId`, `merchantName` and `siteHash`, set when the
    line is added. Products are added from the merchant screens, which already
    load the merchant and its siteHash.
  - The basket-level `merchantId`/`merchantName` stop gating adds. `lineAdded`
    and `recipeLineAdded` no longer clear the basket when the store changes.
  - A selector groups lines into **stores** keyed `siteHash|outletId`, as the
    web's `Pn` does.
  - Lines persisted before this change have no store fields. They are migrated
    from the basket-level `merchantId`/`merchantName` once, on rehydrate.
- **Basket screen:** one section per store, each with its own lines and
  subtotal; one grand total; the "Your basket · not ordered yet" heading when
  orders are in progress.
- **Delivery fee:** the web sends `deliveryFee: 0` for every store. Mobile does
  the same; `basket.deliveryFee` is already always 0.
- **Table orders:** on the web, a basket is a table order only when **every**
  line belongs to the table's store. Otherwise it is a delivery order. Mobile
  uses the same rule.
  - Mobile's "Start a new basket?" prompt, which stops a table order and a
    delivery basket from mixing, stays. *My call:* without it, adding one
    item from another store would silently turn a table order into a delivery
    order. Cost if wrong: one extra prompt the web doesn't show.

### Promotions

- The web loads `GetEcommerceSalePromotionDetails` **per store group** and runs
  the engine on each group's lines with that store's outlet. Results are keyed
  `group:line`, and the discount is their sum.
- **Mobile:** `useBasketPromotions` does the same per group. Its `byLine` map is
  keyed by store and line, and the status is `ready` only when every group has
  loaded.

### Checks before sending

The steps are the same as today, extended to every store:

1. Signed in.
2. An address, plus the phone rule `^\+?[\d\s\-().]+$` with 7–15 digits, trimmed.
3. `beginPlacing`, so the listener connects first.
4. A fresh menu, prices and opening hours **for every store**.
5. `ValidateEcommercePromotions` once, over all lines. Each line carries its own
   `siteHash`, encrypted `outletId` and `clientDiscount`, and the body carries
   `clientTotalDiscount`. The failure rules are as given in the brief.

### Place order (per store, one after another)

- This is exactly the brief's §2, as the bundle confirms: PostMainSale,
  PostMainSaleHelper with `DI_COPY`, `addOrder(snapshot)`, then remove that
  store's lines and call SaveDelivery (a failure there is only a warning).
- A failure for one store is recorded, and the loop goes on to the next.
- The end-of-run messages, the `Store N` fallback and the generic error when
  every store fails all follow the brief.
- A ref guards against a second Place order while one is running.
- **Table orders:** SelfCheckout per store, removing that store's lines after
  each success. HTTP 200 with `success:false` counts as a failure. There is no
  wait and no payment.

### Order in progress

- The snapshot fields, the statuses, `nextAction`, pruning (6 h open, 12 h
  finished, never `paymentDone && !statusDone`) and the stage chip (`slow` after
  10 min) all follow the brief, as confirmed against the bundle's functions
  (`$x`, `EN`, `Lm`, `RN`).
- **Persisted** with the existing redux-persist (AsyncStorage), as its own
  whitelisted slice. Pruning runs on rehydrate.
- **Migration:** a checkout left in flight by the old slice becomes orders in
  progress, as the web migrates `buzztillWaitingCheckout`:
  - `pending`, if its status isn't done yet;
  - otherwise `confirmed`, or `rejected` for status 11.

### The listener

- The hub, the event parsing, the matching, the early-status map (in memory,
  used only while `placing > 0`), echo and duplicate suppression, and the
  `processOrder` lock per order (in memory) are all as in the brief.
  `paymentDone` is saved before the status post.
- **Connected** while `placing > 0` or any order is open. Long polling is kept
  (the mobile transport fix).
- **Catch-up** calls `GetSalesLogs` and applies the rule for statuses 11, 13,
  14 and 15. It runs after start and after every reconnect, as on the web, and
  also when the app returns to the foreground (`AppState` becomes `active`), as
  the brief asks. The web build doesn't do the foreground run; it has no
  equivalent event.
- **On start:** `processOrder` runs for every order whose `nextAction` isn't null.

### UI

- **Orders in progress list**, on the basket screen (above the basket) and on
  Home:
  - Each row shows the store, the total, `#receiptCode`, the item count, "sent N
    min ago" (refreshed every 30 s) and the stage chip.
  - The actions per stage are as in the brief.
  - The list expands on `rejected` or `attention`.
- **Home:** the current `ActiveOrderBar` becomes the summary of this list.
- **Contact support:** mobile has no support form, so it opens an email with
  the order number. *Needs from the user:* the support address.
- **Track order** opens My orders.
- **BasketBar pill:**
  - "{{count}} order(s) in progress";
  - "Order update · tap to see" when an order is rejected or needs attention.
  - It shows even with an empty basket, as long as orders are in progress.
- **The screen after Place order** replaces `WaitingForRestaurantScreen`'s
  single-checkout logic:
  - It covers the orders this Place order created and shows waiting, completing,
    completed or cancelled (the web's `Ot` rule).
  - It reuses the existing step visuals.
  - It has Continue shopping and Go to my orders, and it never blocks.
- **Toasts:** a small in-app toast host, with no new dependency.
  - Placed, confirmed, rejected, attention and reordered, with the web's text.
  - Keyed, so one event never shows twice.
- **Wording:** the web's `inProgress.*`, `checkout.scenario.*`,
  `checkout.partialFailed`, `checkout.storeN` and `checkout.toast.placed*`,
  verbatim (captured from the bundle).

## Testing

- **Pure module:** parsing, matching, `applyStatus`, `nextAction`, prune,
  catch-up, stage, and the reorder lines.
- **The brief's 8 scenarios:**
  - covered with Jest, using a fake API and a fake hub, against the runner and
    the place-order function;
  - each scenario asserts the exact payment and status calls (count, siteHash,
    amount), and that the basket is untouched where it should be.
- **Basket:** grouping, adding from a second store, migration of old lines, and
  removing one store's lines.
- **Device check on Android:** test store 348, only with the user's go-ahead,
  because dev builds place real orders.

## Risks and open items

- **The backend should finish orders.**
  - An order accepted after its device is gone (the tab closed, the app removed)
    is never paid or posted by any client.
  - Recommended fix for both apps: the server pays and posts on acceptance.
  - Until then, this design matches the web exactly.
- **The support email address:** needed from the user.
- **Line keys and product ids across stores:** promotion and line maps are keyed
  by store and line, so two stores selling the same product id can't collide.

## Left to the builder

File layout within `features/`, component styling within the existing theme, and
the toast animation.
