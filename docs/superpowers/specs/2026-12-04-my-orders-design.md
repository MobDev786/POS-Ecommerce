# My orders, from the backend — design

**Date:** 2026-12-04 · **Branch:** `feature/dine-in-table-ordering` · **Size:** small change

## Why

The Orders tab runs on made-up data, and in live mode it fails, because nothing connects it to the backend. The web app's My orders already works against `GetSalesLogs` and the order hubs. Mobile should show the same orders, in the same way.

## Goals

- My orders lists the signed-in customer's real orders from `GetSalesLogs`, newest first.
- Each order shows only what the backend sends: receipt, date, status, items, total, and the address or table.
- The list stays current while it is open, through the same hub events the web uses.

## Non-goals

- Payment and order tracking beyond "accepted". The backend has no APIs for them yet.
- Reorder. It is a separate piece of work.
- Reservations. They wait for the team's decision.

## Anti-goals

- Showing a status, a time or a person the backend didn't send. No made-up steps, arrival times or riders.

## The order flow today (decided by the user)

Placed → waiting for the restaurant → accepted, or rejected. The web works the same way. Nothing comes after "accepted" until the payment and tracking APIs exist.

## Approaches

| Approach | Outcome |
|---|---|
| **A. `GetSalesLogs` plus the web's two hub events** | **Chosen.** Matches the web, and updates arrive as they happen. |
| B. Ask again every 30 seconds instead of listening to the hubs | Not chosen. Simpler, but slower, and different from the web. |
| C. Convert backend statuses into our five fixed steps | Not chosen. Guesses what each status means, which contradicts "show what the backend sends". |

## Design

### Data

- **The call:** `POST /Sell/GetSalesLogs` with `{ OutletID: "1&&_afec-e128-492c-bb5f-3a6030dcad07" }`, the web's fixed value. It needs the sign-in token.
- **The response:** `data.tracks[]`. Each order has:
  - `siteHash`, `salesOrderID`, `receiptCode`, `sellDate`, `salesOrderStatusID`
  - `deliveryFee`, `addressLine1`, `addressLine2`, `city`
  - `saleAttributes[]`, for example `"Table 9908"`
  - `saleTrack[]`, one entry per item: `{ salesOrderItemID, name, note, quantity, totalPrice, discount, promotionName }`
- **Order id:** the number before `&&_` in `salesOrderID`, as checkout already reads it. Events match on that number plus `siteHash`.

### Shown to the customer

- **Order:** receipt "Order #142", the date and time, and the status.
  - It shows the table ("Table 9908") when `saleAttributes` has one.
  - Otherwise it shows the delivery address, made from `addressLine1`, `addressLine2` and `city`, skipping the empty parts.
- **Items:** quantity × name, the note, the price, and the promotion name with its discount when there is one.
- **Total:** item prices − discounts + delivery fee, in euros.
- **Status labels** (`salesOrderStatusID`):

  | Id | Label |
  |---|---|
  | 12 | Waiting for the restaurant |
  | 6 | Accepted |
  | 11 | Rejected |
  | anything else, including 3 | Order placed |

  - `statusName` comes back empty, so the labels come from the id.
  - When a hub event brings an `orderStatusName`, that name is shown instead.

### Live updates, while My orders is open

- **`OrderPlaced`** on `https://orderapi.dakarpos.com/hubs/orders`: reload the list quietly.
- **`OrderTrackingUpdated`** on `https://api.dakarpos.com/hubs/orders`, the hub checkout already connects to:
  - `{ salesOrderId, orderStatusName, trackItemId, isAll, siteHash }`
  - It sets the status name on the matching order. With `isAll` false and a `trackItemId`, it sets it on the matching item only.
- **Connections:** both hubs disconnect when the screen closes. Checkout keeps its own use of the api hub.
- **In development builds:** orders are simulated, so no real hub events arrive. The list itself is read live.

### Order progress timeline (shared, matches the web's waiting step)

The user supplied a screenshot of the web's version. It has four steps, and each step is done, in progress, rejected or not reached yet:

| Status | Order sent | Restaurant accepts | Payment confirmed | Being prepared |
|---|---|---|---|---|
| Waiting (12) | done | in progress | not reached | not reached |
| Accepted (6) | done | done | done | not reached |
| Rejected (11) | done | rejected ("Rejected") | not reached | not reached |
| Other, including 3 | done | not reached | not reached | not reached |

- **Payment confirmed** counts as done once an order is accepted, because the payment is recorded automatically right after acceptance.
- **Being prepared** stays not reached until a tracking API exists.
- **Order number:** a card showing `#<receiptCode>`.

It is used in two places:

1. **Checkout's waiting screen** (`WaitingForRestaurant`), in the web's layout:
   - an "Order sent" badge, the title "Waiting for the restaurant…", and "Your order has been sent. We'll confirm it as soon as the restaurant accepts.";
   - the order number card, then the timeline;
   - the footer "You can leave this screen. Your order will appear in My orders." The app has no push notifications, so it can't promise to notify.
   - The steps follow the checkout state: the restaurant's answer arrives as a hub event, and payment is done once `paymentDone` is set.
2. **My orders' order detail:** the order number card and the timeline at the top, then the items.

### Screens

- **Orders tab:**
  - One list, newest first, pulled down to refresh.
  - Empty, error and signed-out states. Signed out shows the sign-in prompt, not an error.
  - The "live" section and filters become: All, Waiting, Accepted, Rejected.
- **Order detail:** the timeline (above), the fields above, and the per-item status when the hub has sent one.
  - "Order again" and the restaurant link are hidden, because the order carries no store id.
- **Tracking screen** (map, rider, arrival ring):
  - Kept in the code and in navigation, but nothing navigates to it.
  - One flag, `ORDER_TRACKING_ENABLED = false`, controls the entry point. It is turned on once the tracking APIs exist.

### Left to the builder

Mapping code, file layout, the hub wiring and tests, following the checkout code's patterns: gateway route, mapper and RTK endpoint.

## My calls (open questions; the web team can correct these)

1. **Restaurant name.**
   - The order has only `siteHash`. The stores list's `siteHash` is empty, so finding the name would cost one catalogue call per store.
   - Call: no restaurant name for now. Show "Order #142" and the date.
2. **Status 3.**
   - Its meaning is unknown. It appears on table orders.
   - Call: show it as "Order placed".
3. **Total with a discount.**
   - Call: total = item prices − discounts + delivery fee.
