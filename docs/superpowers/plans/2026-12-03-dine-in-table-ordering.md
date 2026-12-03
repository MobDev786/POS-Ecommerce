# Dine-in Table Ordering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A table QR link opens the restaurant in the app, asks "Call the waiter" or "Self checkout", and either alerts staff or lets the customer send a simple-product order to the table (sign-in at Place order).

**Architecture:** Links are parsed into a pending link in the `dineIn` slice; a `TableLink` screen resolves the store/outlet through the gateway and lands on the existing Merchant screen with a table session (persisted, 12 h). Waiter alert and self checkout are new gateway resources that speak the web storefront's exact wire format; the sale payload is a pure mapper ported from the web builder. Location is a pure distance check plus a small permission hook.

**Tech Stack:** React Native 0.87 (Android), Redux Toolkit + RTK Query + redux-persist, React Navigation 7 native stack, `@noble/ciphers`/`@noble/hashes` 1.x (installed), `@react-native-community/geolocation` (new), Jest.

**Spec:** `docs/superpowers/specs/2026-12-03-dine-in-table-ordering-design.md`
**Payload reference:** `docs/superpowers/specs/2026-12-03-web-sale-payload-reference.txt`

## Global Constraints

- API base `https://orderapi.dakarpos.com/api/v1`; every call POST; success only when `msgCode === 'GENERAL_SUCCESS'`, otherwise show `msgDescription`.
- HTTP timeout **30 000 ms** (`env.api.timeoutMs`).
- Link host `order.dakarpos.com`, path `/mt`, passphrase `dakarpos-table-qr-v1` (`env.dineIn.qrKey`).
- Id suffix `enc(id)` = `` `${id}&&_${uuidV4().slice(9)}` ``, fresh per request; unchanged if it already contains `&&_`.
- Error copy, verbatim: "This link is invalid or has expired." · "This restaurant link is missing a storehash or storeid." · "We couldn't find the restaurant for this link. It may be old or mistyped." · "This restaurant has no outlet with id {outletId}." · loading "Finding the restaurant…" · SelfCheckout fallback "Your order could not be sent to the table."
- Simple products only: no `GetRecipeByProductID`; recipe fields sent with web defaults (`isRecipeProduct: false`, `recipeLineCorrelationID: null`, `selectedRecipeExtras: []`, `removedRecipeIngredientIDs: []`, `isRecipeExtra: false`, `recipeExtraItemID: null`).
- No decrypted ids logged outside `__DEV__`.
- `env.dineIn.maxDistanceMeters = 150`, `requireOutletCoordinates = false`; table session TTL 12 h.
- Android only this phase; do not touch iOS files.
- Verify each task with `npx tsc --noEmit -p .`, `npx eslint src __tests__`, `npx jest` — all clean.

## Review Focus

1. **A second link while a table session is active** (e.g. customer moves tables) — the new table replaces the old; the basket is kept only if it is the same restaurant. Test in Task 2.
2. **Signed-in user's 401 mid-order** — session expired during Place order: user is signed out and sent to Sign in, basket kept, order retried after sign-in. Test in Task 3 (`isAuthExpiry`) and manual step in Task 8.
3. **SelfCheckout answers HTTP 200 with `success: false` or a non-GENERAL_SUCCESS code** — must surface as an error, never as "order sent". Test in Task 5.
4. **Location permission permanently denied / GPS off** — blocking sheet with "Open settings", no crash, no endless prompt loop. Test in Task 6 (`evaluateProximity` reasons) + manual in Task 7.
5. **App restarted 13 h after a scan** — expired table must not reappear. Test in Task 2.

---

### Task 1: Link parsing v2 (plain links, aliases, optional table)

**Files:**
- Modify: `src/features/dineIn/tableLink.ts`
- Test: `__tests__/tableLink.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type TableLink = { storeId: number; outletId: number; businessTypeId: number; tableId: number; floorId: number | null };
  export type ParsedLink =
    | { kind: 'table'; link: TableLink }          // tableId > 0
    | { kind: 'store'; link: TableLink }          // tableId 0, floorId null
    | { kind: 'broken' }                          // q present but undecryptable
    | { kind: 'missing-store' }                   // no storeId after merge
    | { kind: 'not-a-table-link' };
  export function parseTableLink(url: string): ParsedLink;
  export function decryptTablePayload(payload: string, key?: string): Map<string, string>; // lower-cased keys
  export function toId(value: string | null | undefined): number;
  ```
  (`parseTableLink`'s old `{ok, table}` result is replaced; Task 2 updates its consumer.)

- [ ] **Step 1: Rewrite the tests** — keep the existing sample/tamper/wrong-key/not-a-link cases adapted to `ParsedLink`, and add:
  - `parseTableLink(SAMPLE_URL)` → `{ kind: 'table', link: { storeId: 351, outletId: 1, businessTypeId: 4, floorId: 20, tableId: 39 } }`
  - plain `https://order.dakarpos.com/mt?storeid=351&outletid=1&businessid=4&floorid=20&tableid=39` → same result
  - aliases, any case: `?storeRequestID=351&OutletID=1&businessTypeID=4&TableId=39&FLOORID=20` → same result
  - token wins over URL params: `?q=<SAMPLE>&tableid=5` → tableId 39
  - `?storeid=351&outletid=1&floorid=20` (no table) → `{ kind: 'store', link: {..., tableId: 0, floorId: null } }`
  - `?q=%%%` and the sample truncated by 10 chars → `{ kind: 'broken' }`
  - `?outletid=1&tableid=39` → `{ kind: 'missing-store' }`
  - `toId`: `'37&&_abc'`→37, `'1e3'`,`'2.5'`,`'-5'`,`'abc'`,`''`,`'9007199254740993'` → 0
  - `?lang=mt&q=<SAMPLE>` → still `table` (lang ignored)

- [ ] **Step 2: Run** `npx jest __tests__/tableLink.test.ts` — Expected: FAIL (new kinds undefined).

- [ ] **Step 3: Implement.** Merge order: decrypted map first, then URL query; lookup by alias list, keys compared lower-case (`storeid|storerequestid`, `outletid`, `businessid|businesstypeid`, `tableid`, `floorid`). A `q` that fails to decrypt returns `broken` immediately (do not fall back to plain params). floorId only when tableId > 0. Keep the Hermes-safe base64/UTF-8 helpers already in the file.

- [ ] **Step 4: Run** `npx jest __tests__/tableLink.test.ts` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(dine-in): parse plain and encrypted table links like the web`

---

### Task 2: Table session state (persisted, expiring)

**Files:**
- Modify: `src/features/dineIn/dineInSlice.ts`, `src/features/dineIn/useTableLinks.ts`, `src/store/index.ts`
- Test: `__tests__/dineInSlice.test.ts`

**Interfaces:**
- Consumes: `ParsedLink`, `TableLink` (Task 1).
- Produces:
  ```ts
  export type TableSession = {
    tableId: number; floorId: number | null; siteHash: string;
    storeRequestID: number; outletId: number; businessTypeId: number;
    merchantId: MerchantId; restaurantName: string; startedAt: number; // epoch ms
  };
  export type DineInState = { pendingLink: ParsedLink | null; table: TableSession | null };
  export const TABLE_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
  actions: linkReceived(ParsedLink), linkHandled(), tableStarted(TableSession), tableEnded()
  export const selectPendingLink: (s) => ParsedLink | null;
  export const selectActiveTable: (s, now?: number) => TableSession | null; // null when expired
  ```
- `useTableLinks` dispatches `linkReceived` for every kind except `not-a-table-link`; production builds never log the link.

- [ ] **Step 1: Write tests**
  - `tableStarted` then `selectActiveTable(state, startedAt + TTL - 1)` → session; at `startedAt + TTL + 1` → `null` (Review Focus 5)
  - `tableStarted(B)` over an active `A` replaces it (Review Focus 1)
  - `tableEnded` → `table: null`; `linkHandled` → `pendingLink: null`
  - `linkReceived({kind:'store',...})` leaves `table` untouched (clearing happens on resolution, Task 7)

- [ ] **Step 2: Run** `npx jest __tests__/dineInSlice.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement** the slice; in `src/store/index.ts` wrap `dineInReducer` in its own `persistReducer({ key: 'buzztill-dine-in', storage: AsyncStorage, whitelist: ['table'] }, dineInReducer)` so `pendingLink` is never persisted. Update `useTableLinks` to the new actions.

- [ ] **Step 4: Run** `npx jest` — Expected: PASS (all suites).

- [ ] **Step 5: Commit** `feat(dine-in): persisted table session with 12h expiry`

---

### Task 3: Remote plumbing — id suffix, 30 s timeout, 401 sign-out, catalogue for ordering

**Files:**
- Modify: `src/config/env.ts` (timeoutMs 30000), `src/services/remote/mappers/common.ts`, `src/services/remote/dto.ts`, `src/services/remote/mappers/catalogue.ts`, `src/services/remote/gateway.ts` (`fetchStoreCatalogue`, `merchants/:id`), `src/services/api/baseQuery.ts`, `src/types/domain.ts`
- Test: `__tests__/remoteMappers.test.ts` (extend), `__tests__/remoteIds.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // mappers/common.ts
  export function suffixId(id: string | number, uuid?: () => string): string; // enc()
  export const randomUuidV4: () => string;   // Math.random based (Hermes has no crypto.randomUUID)
  // types/domain.ts
  MerchantDetail.siteHash?: string;           // from GetAllStoresWithProducts
  Product.stock?: number;                     // totalInventoryCount
  // basket/basketSlice.ts
  BasketLine.stock?: number;                  // copied from Product.stock when added (Task 8 sets it)
  // dto.ts
  StoreWithProductsDto.siteHash, OutletDto.latitude?/lat?/longitude?/lng?/long?: number|string
  // baseQuery.ts
  export const isAuthExpiry: (status: number, token: string | null) => boolean; // 401 && token
  ```
- `merchants/:id` now loads every catalogue page: `productPageSize: 100`, loop `productPageNo` while `hasMoreProducts`, cap 20 pages; sections merged by `categoryID`.

- [ ] **Step 1: Write tests**
  - `suffixId(39, () => '1234abcd-ab12-4c3d-8e9f-0123456789ab')` → `'39&&_ab12-4c3d-8e9f-0123456789ab'`
  - `suffixId('39&&_x')` → `'39&&_x'`
  - two `suffixId(39)` calls differ; `randomUuidV4()` matches `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/`
  - `mapStoreToMerchantDetail` with `siteHash: 'D5FaTazsmwM^'` → `detail.siteHash === 'D5FaTazsmwM^'`; product with `totalInventoryCount: 198` → `stock === 198`
  - merging two catalogue pages with the same `categoryID` yields one section with both pages' products (export `mergeCataloguePages(stores: StoreWithProductsDto[]): StoreWithProductsDto` from catalogue.ts)
  - `isAuthExpiry(401, 'tok')` true; `(401, null)` false; `(500, 'tok')` false

- [ ] **Step 2: Run** `npx jest` — Expected: FAIL on the new tests.

- [ ] **Step 3: Implement.** In `baseQuery`, when `isAuthExpiry(error.status, token)` dispatch `signedOut()` via `api.dispatch` before returning the error.

- [ ] **Step 4: Run** `npx jest` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(remote): id suffixing, full catalogue paging, 401 sign-out`

---

### Task 4: Resolve the store from a link (Step A)

**Files:**
- Create: `src/features/dineIn/api/dineInApi.ts`
- Create: `src/services/remote/mappers/dineIn.ts`
- Modify: `src/services/remote/gateway.ts` (handler `dine-in/resolve`), `src/services/mock/handlers.ts` (same route)
- Test: `__tests__/dineInMappers.test.ts`

**Interfaces:**
- Consumes: `TableLink` (Task 1), `encodeMerchantId` (existing), `OutletDto` coordinates (Task 3).
- Produces:
  ```ts
  export type ResolvedRestaurant = {
    merchantId: MerchantId; storeRequestID: number; outletId: number; businessTypeId: number;
    restaurantName: string; coordinates: { latitude: number; longitude: number } | null;
  };
  // mappers/dineIn.ts
  export function resolveRestaurant(data: unknown, link: TableLink): ResolvedRestaurant; // throws RemoteError(404, <copy>)
  export function outletCoordinates(outlet: OutletDto): { latitude: number; longitude: number } | null;
  // dineInApi.ts
  useResolveTableLinkQuery(link: TableLink)  // url 'dine-in/resolve', body { link }
  ```
- Request body: `{ businessTypeIDs: [link.businessTypeId || 20, 4] }`; businessTypeId in the result = link's, else the store's.

- [ ] **Step 1: Write tests** for `resolveRestaurant`:
  - array of stores, store 351 with outlets 2 and 1, link outlet 1 → outletId 1, name `'mc'`, merchantId `'4.351.1'`
  - flat outlet rows `[{storeRequestID:351, storeName:'mc', storeOutletID:'1&&_x', ...}]` → grouped, same result
  - link outletId 0 → first outlet
  - store missing → throws with "We couldn't find the restaurant for this link. It may be old or mistyped."
  - outlet 7 missing → throws "This restaurant has no outlet with id 7."
  - `outletCoordinates({ latitude: '35.9', longitude: '14.5' })` → numbers; `{ lat: 0, lng: 0 }` and missing → `null`; out-of-range (lat 95) → `null`

- [ ] **Step 2: Run** `npx jest __tests__/dineInMappers.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement** mapper, gateway handler (POST `REMOTE.stores.withOutlets`, `unwrap`, `resolveRestaurant`), RTK endpoint, and a mock handler resolving any link to the first mock restaurant.

- [ ] **Step 4: Run** `npx jest` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(dine-in): resolve store and outlet from a table link`

---

### Task 5: Waiter alert and self checkout (wire format)

**Files:**
- Create: `src/services/remote/mappers/sale.ts`
- Modify: `src/services/remote/endpoints.ts` (`dineIn.waiterAlert: '/Sell/WaiterAlert'`, `dineIn.selfCheckout: '/Sell/SelfCheckout'`, version `v1`), `src/services/remote/gateway.ts` (handlers `dine-in/waiter-alert`, `dine-in/self-checkout`), `src/features/dineIn/api/dineInApi.ts`, `src/services/mock/handlers.ts`
- Test: `__tests__/sale.test.ts`

**Interfaces:**
- Consumes: `suffixId` (Task 3), `decodeProductId` (existing), `BasketLine` (existing), `TableSession` (Task 2).
- Produces:
  ```ts
  // mappers/sale.ts — port of the web builder `sn`, simple products only
  export function buildSalePayload(lines: readonly BasketLine[], outletId: number, uuid?: () => string): SalePayload;
  export function tableQuery(t: { siteHash: string; tableId: number; floorId: number | null }, uuid?: () => string): string; // "?sitehash=..&tableid=..[&floorid=..]"
  export function assertTableOrderAccepted(envelope: unknown): void; // throws RemoteError
  // dineInApi.ts
  useCallWaiterMutation()        // body: Pick<TableSession,'siteHash'|'tableId'|'floorId'>
  useSendTableOrderMutation()    // body: { table: TableSession; lines: BasketLine[] } → { reference: string }
  ```
- Payload values (from the reference): order `BehaviorName: 1`, `SaleChannelID: 2`, `E_RegisterID: '-1&&_a1f3-bd33-4e1e-b607-723384cb0661'`, `CashRegPaymentID: '-1&&_a3d9-7e20-40bc-9ad4-847001940e19'`, `E_SalesOrderStatusID: '12&&_9efa-1ea9-4faf-88ed-a48e65b46643'`, `E_OutletID: suffixId(outletId)`; per line `E_ProductID` = raw backend id (`decodeProductId(line.productId).productID`), `BasePrice` = unit price, `UnitPrice` = base × qty, `taxRate` 0, `E_Tax_id: '2&&_4fd7-e879-4321-990c-fe7fe5837576'`, `TaxName: 'VAT'`, `currentInventory` = `line.stock ?? 0`, recipe defaults per Global Constraints. Field list and order exactly as in the reference file.

- [ ] **Step 1: Write tests**
  - two lines (€2.50 × 2 with id `'4.351.1|35&&_b611'`, €1 × 1) → `TotalPrice 6`, `AmountToPay 6`, `totalItems 3`, `Products[0].E_ProductID === '35&&_b611'`, `Products[0].UnitPrice === 5`, `Products[0].BasePrice === 2.5`, `E_SalesOrderStatusID` as above
  - every top-level and per-line key in the reference builder is present (assert against a key list copied from the reference)
  - `tableQuery({siteHash:'D5FaTazsmwM^', tableId:39, floorId:20}, fixedUuid)` → `'?sitehash=D5FaTazsmwM%5E&tableid=39%26%26_ab12-…&floorid=20%26%26_ab12-…'`; with `floorId: null` → no `floorid`
  - `assertTableOrderAccepted({ msgCode:'GENERAL_SUCCESS', data:{ success:false, message:'Kitchen closed' } })` throws "Kitchen closed"; `{ data:{ success:false } }` throws "Your order could not be sent to the table."; `{ msgCode:'ERROR', msgDescription:'X' }` throws "X"; `{ msgCode:'GENERAL_SUCCESS', data:{} }` passes (Review Focus 3)

- [ ] **Step 2: Run** `npx jest __tests__/sale.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement** mapper and handlers: waiter alert POSTs `REMOTE.dineIn.waiterAlert` with `suffix: tableQuery(...)` and no body; self checkout POSTs the payload with the same suffix and runs `assertTableOrderAccepted`. Reference returned to the screen: `data.receiptCode ?? data.salesOrderId ?? ''`.

- [ ] **Step 4: Run** `npx jest` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(dine-in): waiter alert and self checkout in the web's wire format`

---

### Task 6: Location check

**Files:**
- Create: `src/features/dineIn/proximity.ts`, `src/features/dineIn/useProximityCheck.ts`
- Modify: `package.json` (add `@react-native-community/geolocation`), `android/app/src/main/AndroidManifest.xml` (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`)
- Test: `__tests__/proximity.test.ts`

**Interfaces:**
- Consumes: `ResolvedRestaurant.coordinates` (Task 4), `env.dineIn`.
- Produces:
  ```ts
  export type Proximity = { ok: true; skipped: boolean } | { ok: false; reason: 'too-far' | 'denied' | 'blocked' | 'unavailable'; distanceMeters?: number };
  export function distanceMeters(a: LatLng, b: LatLng): number;  // haversine, R = 6 371 000
  export function evaluateProximity(outlet: LatLng | null, fix: { coords: LatLng; accuracy: number } | null, failure?: 'denied' | 'blocked' | 'unavailable'): Proximity;
  export function useProximityCheck(outlet: LatLng | null): { status: 'checking' | 'done'; result: Proximity | null; retry: () => void; openSettings: () => void };
  ```
- Rule: pass when `distance - accuracy <= env.dineIn.maxDistanceMeters`; outlet `null` → `{ ok: true, skipped: true }` unless `requireOutletCoordinates`. Permission via `PermissionsAndroid.request(ACCESS_FINE_LOCATION)` with rationale "We use your location only to confirm you're at the restaurant."; `never_ask_again` → `blocked`. Fix: `Geolocation.getCurrentPosition` with `enableHighAccuracy: true, timeout: 15000, maximumAge: 300000`.

- [ ] **Step 1: Write tests**
  - `distanceMeters` Valletta (35.8989, 14.5146) → Sliema (35.9122, 14.5042) ≈ 1 750 m ±50
  - 120 m away, accuracy 10 → ok; 200 m, accuracy 10 → `too-far` with `distanceMeters`; 200 m, accuracy 80 → ok
  - outlet `null` → `{ ok: true, skipped: true }`
  - failure `'blocked'` → `{ ok: false, reason: 'blocked' }` (Review Focus 4)

- [ ] **Step 2: Run** `npx jest __tests__/proximity.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement**, then `npm install @react-native-community/geolocation` and add the two permissions.

- [ ] **Step 4: Run** `npx jest` and `cd android && ./gradlew :app:assembleDebug` — Expected: PASS / BUILD SUCCESSFUL.

- [ ] **Step 5: Commit** `feat(dine-in): location check against the outlet`

---

### Task 7: Landing — TableLink screen, choice sheet, waiter flow

**Files:**
- Create: `src/features/dineIn/screens/TableLinkScreen.tsx`, `src/features/dineIn/components/TableChoiceSheet.tsx`, `src/features/dineIn/components/TableBar.tsx`, `src/features/dineIn/components/ProximityGate.tsx`, `src/features/dineIn/DineInLinkRouter.tsx`
- Modify: `src/navigation/types.ts` (`TableLink: undefined`; `Merchant: { merchantId: MerchantId; tableArrival?: boolean }`), `src/navigation/RootNavigator.tsx` (register `TableLink`, mount `DineInLinkRouter` inside `NavigationContainer`), `src/features/merchants/screens/MerchantScreen.tsx`, `src/App.tsx` (remove `TableLinkListener` if moved)

**Interfaces:**
- Consumes: `selectPendingLink`, `linkHandled`, `tableStarted`, `tableEnded`, `selectActiveTable` (Task 2); `useResolveTableLinkQuery` (Task 4); `useCallWaiterMutation` (Task 5); `useProximityCheck` (Task 6); `guestSessionStarted`, `selectIsAuthenticated` (existing auth slice); `MerchantDetail.siteHash` (Task 3).
- Behaviour:
  - `DineInLinkRouter`: on a pending link → `navigation.navigate('TableLink')` (once the navigator is ready).
  - `TableLinkScreen`: `broken` / `missing-store` → error state with the Global Constraints copy and "Go home"; otherwise "Finding the restaurant…" while resolving, error copy on failure; on success: start guest session if not authenticated, `kind:'store'` → `tableEnded()`, then `navigation.replace('Merchant', { merchantId, tableArrival: kind === 'table' })`, `linkHandled()`.
  - `MerchantScreen` when `tableArrival`: once `detail.siteHash` is loaded, `tableStarted({...})`; render `ProximityGate` → on pass, open `TableChoiceSheet` ("Table 39 · mc", **Call the waiter**, **Self checkout**). Waiter → `callWaiter`, success text "A waiter is on the way", button disabled with "On the way · {s}s" for 60 s; error shows the message with **Try again**. Self checkout → close sheet, browse. `TableBar` ("Table 39 · Call waiter · Leave table") shows whenever the active table's `merchantId` equals this screen's; Leave → `tableEnded()`.
  - `ProximityGate` failure sheet copy: too-far "You need to be at {restaurant} to order to this table."; denied/blocked "Allow location so we can confirm you're at the restaurant." with **Open settings** (blocked) / **Try again**; table actions disabled, menu browsable.

- [ ] **Step 1: Implement** the components and wiring above.

- [ ] **Step 2: Verify** `npx tsc --noEmit -p .`, `npx eslint src __tests__`, `npx jest` — clean.

- [ ] **Step 3: Manual check on Android (debug build, emulator or device):**
  - `adb shell am start -a android.intent.action.VIEW -d "https://order.dakarpos.com/mt?q=oEIONm3qs0fOk0yg5lCsfx3u585XzdqG8DbJgQ2eSTO1_XGyfXHt48Eg6GiPMCFfZaI4isCCpOTtUAbwQZW3r9opYCwCfIS5EdoMawVvReBmaFl7fg" com.buzztill.ecommerce` from cold and from running → "mc" menu, choice sheet "Table 39".
  - Call the waiter → success + 60 s countdown.
  - `...mt?q=%25%25%25` → Broken link screen; `...mt?storeid=351&outletid=1&businessid=4` → menu, no sheet, no table bar.
  - Deny location twice ("don't ask again") → blocking sheet with Open settings (Review Focus 4).
  - Kill and relaunch the app → table bar still on the mc menu.

- [ ] **Step 4: Commit** `feat(dine-in): table landing, choice sheet and waiter call`

---

### Task 8: Self checkout — table basket, sign-in at Place order, confirmation

**Files:**
- Create: `src/features/dineIn/screens/TableOrderSentScreen.tsx`, `src/features/dineIn/usePlaceTableOrder.ts`
- Modify: `src/features/basket/screens/BasketScreen.tsx`, `src/features/merchants/screens/ProductScreen.tsx` (confirm before clearing another restaurant's basket while a table is active), `src/navigation/types.ts` (`TableOrderSent: { tableId: number; restaurantName: string; reference: string }`), `src/navigation/RootNavigator.tsx`

**Interfaces:**
- Consumes: `selectActiveTable`, `tableEnded` (Task 2); `useSendTableOrderMutation` (Task 5); `useProximityCheck` (Task 6); `selectBasket`, `selectBasketLines`, `basketCleared`, `lineAdded` (existing basket slice); `selectSession` (existing auth slice; note `selectIsAuthenticated` is also true for guests).
- `ProductScreen` passes `stock: product.stock` into the `lineAdded` line.
- Behaviour:
  - Basket is a table order when the active table's `merchantId === basket.merchantId`. Then: header "Ordering to Table 39", no delivery address, slot or delivery fee rows; button **"Place order"** (subtitle "Sent to table 39").
  - Place order: proximity re-check if the last fix is older than 5 min; guest (no session) → set `awaitingSignIn` and `navigation.navigate('SignIn')`; when the screen regains focus with a session and `awaitingSignIn`, place the order automatically (sign-up flow ends signed in, or on Sign in with email prefilled — both return here).
  - Success → clear basket, `tableEnded()`, `navigation.replace('TableOrderSent', …)` ("Order sent to table 39", "The restaurant has your order.", **Back to menu** / **Done**). Failure → error text under the button, basket kept. 401 → handled by Task 3 sign-out, then the same sign-in path (Review Focus 2).
  - `usePlaceTableOrder()` returns `{ placeOrder: () => void; isPlacing: boolean; error: string | null }` and holds the awaiting-sign-in logic.

- [ ] **Step 1: Implement** the above.

- [ ] **Step 2: Verify** `npx tsc --noEmit -p .`, `npx eslint src __tests__`, `npx jest` — clean.

- [ ] **Step 3: Manual check on Android:** as guest, scan → Self checkout → add 2 items → Place order → Sign in → order sends without re-tapping → "Order sent to table 39"; the restaurant receives it (check the POS). Repeat signed in. Add an item from another restaurant while the table is active → confirmation prompt.

- [ ] **Step 4: Commit** `feat(dine-in): self checkout to the table with sign-in at place order`

---

## Self-review notes

- Spec coverage: parsing §1 → T1; Step A §2 → T4; Step B/paging §3 → T3; session §4 → T2; guests §5 → T7/T8; location §6 → T6/T7; sheet §7 → T7; waiter §8 → T5/T7; self checkout §9 → T5/T8; plumbing §10 → T3; acceptance 1–8 → T1, T2, T7, T8 manual checks.
- Recipes, promos, payment, iOS: out of scope per spec.
