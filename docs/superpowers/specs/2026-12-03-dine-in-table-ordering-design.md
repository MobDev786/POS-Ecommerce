# Dine-in table ordering — design

Date: 2026-12-03 · Revision 2 (aligned with the web storefront's table-QR spec)
Platform for this phase: **Android** (iOS deferred, see Constraints)

## Intent

A customer sitting in a restaurant scans the QR code on their table. The code
opens the Buzztill app on that restaurant with the table attached, and the
customer chooses how to order:

- **Call the waiter** — staff are alerted and take the order by hand.
- **Self checkout** — the customer orders from the restaurant's menu and the
  order is sent to their table.

The web storefront already does this; the app must behave the same way for
the same printed code, plus two app-only rules the user asked for: the
waiter / self-checkout choice on arrival, and a check that the phone is at the
restaurant.

## Goals

1. A table link opens the app on that restaurant's menu as a table order,
   whether it cold-starts the app or arrives while it runs (Android).
2. Encrypted (`q=`) and plain (`storeid=…&tableid=…`) links behave the same.
3. First-time users enter as guests; nothing blocks browsing or calling a
   waiter.
4. Once outlets have coordinates, the table actions are refused away from the
   restaurant.
5. "Call the waiter" sends `/Sell/WaiterAlert`.
6. "Self checkout" sends the basket with `/Sell/SelfCheckout` — no payment step.
7. The table context survives the app being killed and reopened.

## Non-goals (this phase)

- **Payment.** Table orders have no payment step (the web sends SelfCheckout
  without one). Payment for table orders comes later if the business wants it.
- **iOS** build and verification (config is in place, untested).
- **In-app QR scanner** — scanning is with the phone's camera.
- **Normal (delivery) checkout** via PostMainSale. Self checkout builds the
  same sale payload, so it lays the groundwork, but wiring delivery checkout
  is separate work.
- Promo codes at the table, languages (`?lang=` is read and ignored — the app
  is English-only), Play Store redirect for non-installed users.

## Anti-goals

- A customer believes an order reached the kitchen when it did not: any
  failure from SelfCheckout must be shown, never swallowed.
- Treating a valid token as proof of anything. The passphrase is public; the
  backend must validate orders. The app's own guard is the location check.
- Logging decrypted ids in release builds.
- A basket from another restaurant being sent to a table.

## Constraints and facts (verified)

- **Link:** `https://order.dakarpos.com/mt?q=<token>` (`/mt` = Malta). Token:
  base64url, no padding; first 12 bytes IV, rest AES-GCM ciphertext + 16-byte
  tag; key `SHA-256(utf8(passphrase))`, passphrase `dakarpos-table-qr-v1`
  (config). Decrypts to `storeid, outletid, businessid, floorid, tableid`.
  Sample → store 351, outlet 1, business type 4, floor 20, table 39.
- **Android App Links verified** (assetlinks.json live, Google verifier OK).
  Release builds use the debug key today; the production fingerprint must be
  added before store release.
- **siteHash** comes from `GetAllStoresWithProducts` (`data.stores[0].siteHash`;
  store 351 → `D5FaTazsmwM^`). `GetAllStoresWithOutlets` returns it empty.
- **Outlets have no coordinates yet.** Backend will add them; names unknown.
- **No backend for orders exists in the app yet.** `orders/place` is unwired
  (live mode → 501). SelfCheckout is the first real sale submission.
- Responses are `{ msgCode, msgDescription, data }`; any msgCode other than
  `GENERAL_SUCCESS` is an error showing `msgDescription`. (Registration showed
  that refusals can also come back as GENERAL_SUCCESS — check `data` too.)

## Already built (preparation)

- Android intent filter (`autoVerify`) for `https://order.dakarpos.com/mt`;
  iOS entitlements + SceneDelegate forwarding (untested).
- `tableLink.ts` (decrypt/parse, 7 tests incl. the sample), `dineInSlice`,
  `useTableLinks` (cold start + running), `env.dineIn` settings.

**Needs changing to match the web spec:** plain-link support, case-insensitive
aliases, `tableId` optional (store-only links), floorId only with a tableId,
"missing storeid" error, and persistence (below).

## Approaches considered

Opening the app (decided with the user): verified https links on the existing
domain — chosen; custom scheme and unverified links rejected (reprinting /
Android 12+ opens the browser).

Libraries (Claude's calls): `@noble/ciphers` + `@noble/hashes` 1.x (installed);
`@react-native-community/geolocation` for location.

Sale payload: **port the web's builder field for field** (reference:
`2026-12-03-web-sale-payload-reference.txt`) rather than designing a smaller
payload — the backend accepts exactly what the web sends, and the user asked
not to guess.

## The flow

```
link ─▶ parse (q decrypted first, URL params as fallback)
          │ bad token ─▶ Broken link screen: "This link is invalid or has expired." [Go home]
          │ no storeId ─▶ "This restaurant link is missing a storehash or storeid."
          ▼
   "Finding the restaurant…"  Step A: GetAllStoresWithOutlets
          │ store missing ─▶ "We couldn't find the restaurant for this link. It may be old or mistyped."
          │ outlet missing ─▶ "This restaurant has no outlet with id {outletId}."
          ▼
   no session? ─▶ guest session (onboarding skipped)
          ▼
   Restaurant screen (Step B: GetAllStoresWithProducts → siteHash)
          │ no tableId ─▶ normal restaurant, any saved table cleared. Done.
          ▼
   save table { tableId, floorId, siteHash, store, outlet }  (Step C, persisted)
          ▼
   location check ──far / denied──▶ blocking sheet (reason, Open settings, Try again)
          │ near, or outlet has no coordinates (logged)
          ▼
   Choice sheet "Table 39 · mc":  [Call the waiter]  [Self checkout]
      │                                   │
      ▼                                   ▼
   WaiterAlert ─▶ "A waiter is on     browse menu with "Table 39" bar;
   the way", 60 s cooldown;           basket ─▶ guest? sign in / sign up ─▶
   stays on the menu                  SelfCheckout ─▶ "Order sent to table 39"
```

### 1. Parsing (extend `tableLink.ts`)

Values from the decrypted token first, then the URL's own params,
case-insensitive aliases: storeId ← `storeid|storeRequestID`; outletId ←
`outletid|outletId|outletID`; businessTypeId ← `businessid|businessTypeID`;
tableId ← `tableid|tableId`; floorId ← `floorid|floorId|floorID`, only when a
tableId exists. Ids: part before `&&`, digits only, safe positive integer, else
0 (missing). Outcomes: `table` / `store-only` / `broken` / `missing-store` /
`not-a-table-link`.

### 2. Step A — resolve store and outlet

`POST /Storefront/GetAllStoresWithOutlets` with
`{ "businessTypeIDs": [businessTypeId || 20, 4] }` (as the web sends it). Find
the store by `storeRequestID`; if `data` is a flat outlet list, group by
`storeRequestID` first. Outlet by numeric part of `storeOutletID`; no outletId →
first outlet. Loading screen "Finding the restaurant…". New gateway resource
`dine-in/resolve`.

### 3. Step B — restaurant menu

Navigate to the existing Merchant screen for that outlet (the app's
`MerchantId` encodes businessTypeID, storeRequestID, outletID). Its catalogue
call is already `GetAllStoresWithProducts`; extend it to expose `siteHash`,
use `productPageSize: 100`, and load further pages while `hasMoreProducts`
(the screen currently reads page 1 only). Products must also carry the tax
fields the sale payload needs (`taxRate`, `taxId`, `taxName`, `basePrice`,
`retailPrice`, `totalInventoryCount`, `size`).

### 4. Step C — table session (persisted)

`dineIn.table = { tableId, floorId, siteHash, storeRequestID, outletId,
businessTypeId, merchantId, restaurantName, startedAt }`, **persisted** (added
to the redux-persist whitelist) so a restart keeps it. A link with no tableId
clears it. A basket is a table order only if its merchant is the table's
restaurant (the web compares siteHash). Ends on: order sent, "Leave table",
a new link, or **12 hours** after `startedAt` (Claude's call — stops yesterday's
table reopening; the web keeps it for the browser session).

### 5. Guests

No session → `guestSessionStarted()`, onboarding skipped; browsing and calling a
waiter need no account. **Sending a self-checkout order requires sign-in or
sign-up** (web rule): tapping "Send order" as a guest opens Sign in / Sign up,
then returns to the basket to send.

### 6. Location check (app-only)

Runs after the restaurant resolves, before the choice sheet; repeats before
WaiterAlert or SelfCheckout if the last fix is over 5 minutes old.
Permission "while using the app", explained first. Outlet with coordinates →
within `env.dineIn.maxDistanceMeters` (150 m), GPS accuracy counted in the
customer's favour. Outlet without → pass and log, unless
`requireOutletCoordinates`. Denied / off / too far → blocking sheet; the menu
stays browsable but the table actions are disabled. Coordinates read in the
outlet mapper — the single place to update when the field names are known.

### 7. Choice sheet

`SheetModal` over the menu: "Table 39 · <restaurant>", **Call the waiter**,
**Self checkout**. Dismissing keeps the table; a "Table 39" bar on the menu
reopens it and carries a "Call waiter" shortcut (the web shows that button
whenever a tableId exists).

### 8. Call the waiter

`POST /v1/Sell/WaiterAlert?sitehash=<siteHash>&tableid=<enc>&floorid=<enc>`, no
body, `floorid` omitted without a floor, params URL-encoded. `enc(id)` =
`<id>&&_<uuid v4 with its first 9 characters removed>`, fresh per request,
passed through unchanged if it already contains `&&_`. Success → "A waiter is
on the way", 60 s cooldown with countdown. Error → `msgDescription` with retry.

### 9. Self checkout

Menu → basket (normal basket; adding from another restaurant asks before
clearing). The basket shows "Ordering to Table 39", no delivery fee or slot,
button "Send order to table 39". Send →
`POST /v1/Sell/SelfCheckout?sitehash=…&tableid=<enc>&floorid=<enc>` with the
sale payload ported from the web builder (`sn`): per line BasePrice, Quantity,
UnitPrice = base × qty, tax = UnitPrice × taxRate, TaxComponents, default
`E_Tax_id`, `E_SalesOrderStatusID`, `E_RegisterID` /`CashRegPaymentID`
defaults (`-1&&_…`), `SaleChannelID: 2`, `E_OutletID: enc(outletId)`, totals.
Response `(res.data ?? res).success === false` → show its message. Success →
basket cleared, table session ended, confirmation "Order sent to table 39".

### 10. Platform plumbing

- HTTP timeout 20 s → **30 s** (web spec). A 401 while signed in signs the user
  out.
- No decrypted ids in logs outside `__DEV__`.

## Decisions made by Claude (please check)

1. Guest session automatic on scan; sign-in asked only when sending an order.
2. Table session persisted, expiring 12 h after the scan.
3. Location: 150 m, accuracy in the customer's favour, re-checked before an
   action if the fix is older than 5 min; without coordinates → allowed.
4. Choice sheet shown once on arrival; "Table 39" bar to reopen it.
## Decided by the user (2026-12-03)

- **Simple products first; recipes next phase.** `GetRecipeByProductID`,
  recipe lines and extras in the sale payload are out of this phase; recipe
  fields in the payload are sent with the web's empty defaults.
- **The choice modal opens as soon as the link lands on the restaurant
  screen**, and the flow proceeds by the choice (waiter alert, or browse and
  order).
- **Sign-in / sign-up is asked at "Place order"** for a guest; after signing
  in or up the order is completed without the customer re-tapping anything.
- Design approved.

## Left to the builder

Screen copy beyond the strings above, layouts within the design system,
module layout under `src/features/dineIn/`, tests for parsing aliases, payload
builder (against the web reference), distance check, id suffixing and the
coordinator.

## Acceptance (from the web spec, plus app rules)

1. The sample token opens store 351, outlet 1, table 39 / floor 20, waiter
   button visible.
2. A plain `/mt?storeid=…&outletid=…&businessid=…&tableid=…` link behaves the
   same.
3. `q=%%%` or a truncated token shows the Broken link screen, no crash.
4. A link without tableid opens the restaurant with normal behaviour and clears
   any table.
5. `tableid=1e3` counts as missing.
6. Restarting on the restaurant screen keeps the table.
7. Two WaiterAlert / SelfCheckout requests carry different `&&_` suffixes.
8. Away from an outlet that has coordinates, the table actions are refused.

## Open items owned by others

- Backend: outlet coordinates and their field names.
- Release: production signing fingerprint in `assetlinks.json`.
- iOS: AASA served by IIS, Associated Domains capability, Mac build.
