# Multi-store basket and orders in progress — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the mobile app in line with the web: the basket holds several
stores, Place order makes one sale per store, and each placed order is finished on
its own after the restaurant answers. The customer keeps shopping meanwhile.

**Architecture:**
- **Basket.** Each line carries its store (`merchantId`, `merchantName`,
  `siteHash`), and the basket groups lines into stores.
- **Orders in progress.** A new persisted `ordersInProgress` slice holds the
  immutable snapshots. A pure module holds all the order rules.
- **Runner.** A dependency-injected runner (hub, API, store, toasts), mounted once
  by a hook, finishes the orders. It replaces `checkoutSlice` and the step runner.
- **Place order.** A dependency-injected `placeStoreOrders` function does the work;
  `usePlaceDeliveryOrder` wires it up.

**Tech Stack:** React Native 0.87, Redux Toolkit + RTK Query, redux-persist
(AsyncStorage), `@microsoft/signalr` (long polling), Jest.

**Spec:** `docs/superpowers/specs/2026-12-07-multi-store-orders-in-progress-design.md`.
The pasted brief and the web bundle are quoted there.

## Global Constraints

- Every sale, payment and status call uses **that order's** `siteHash` and encoded
  outlet. `PaymentAmount` is **that order's** `total` (euros).
- **Payment happens at most once per order.**
  - Dispatch `paymentDone` immediately after AddSalesOrderPayments succeeds, before
    the status post.
  - An in-memory lock lets only one `processOrder` run per order key.
- **The basket is changed only by:**
  - Place order (removing the lines it placed);
  - Add items to basket (reorder);
  - the customer.

  The runner never imports basket actions.
- **Constants:**
  - statuses: accepted `6`, rejected `11`; catch-up rejected set `{11,13,14,15}`;
  - pruning: open orders after `6 h`, finished ones after `12 h`;
  - stage: `slow` after `10 min`;
  - the "sent N min ago" refresh: every `30 s`.
- **Copy is verbatim English from the web** (spec §UI).
  - Plurals: `_one` when `count === 1`, otherwise `_other`.
- **Live orders are real** (`env.liveOrders: true`). Never tap Place order on a
  device without the user's go-ahead; test store 348.
- **Code rules:**
  - Don't run prettier on existing files.
  - Commit on `feature/dine-in-table-ordering` only.
  - Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Tests:**
  - live in `__tests__/` at the repo root;
  - run with `npx jest <file>`;
  - the full suite is `npx jest`.

## Review Focus

1. **A basket persisted before this change.** Lines without `merchantId`,
   `merchantName` or `siteHash` must still place correctly. Task 1 migrates them;
   `useStoreSiteHashes` fills in missing siteHashes.
2. **A checkout persisted by the old `checkoutSlice` mid-order.** It must become
   orders in progress, never be dropped and never be paid twice (Task 4 migration
   test).
3. **The hub event arriving while `addOrder` is mid-dispatch** (scenario 8), and
   **two identical events in a row** (scenario 7). There must be exactly one status
   post.
4. **The app killed after the payment and before the status post** (scenario 5).
   On restart: a status post only, and a prune must never drop the order.
5. **A table basket.** It must still place through SelfCheckout and never become a
   delivery order. A mixed basket is never a table basket (Task 1 `isTableBasket`
   test).

---

### Task 1: Basket lines carry their store

**Files:**
- Modify: `src/features/basket/basketSlice.ts`, `src/features/dineIn/tableCheckout.ts`,
  `src/features/dineIn/arrivalBasket.ts`, `src/features/dineIn/useBasketSwitchGuard.ts`,
  `src/features/dineIn/components/TableExperience.tsx`,
  `src/features/dineIn/components/TableResumePrompt.tsx`,
  `src/features/merchants/screens/MerchantScreen.tsx`,
  `src/features/merchants/screens/ProductScreen.tsx`,
  `src/features/orders/screens/CheckoutScreen.tsx`, `src/store/index.ts`
- Test: `__tests__/basketStores.test.ts`, plus updates to
  `__tests__/tableCheckout.test.ts` and `__tests__/arrivalBasket.test.ts`

**Interfaces:**
- **Produces:**
  - `BasketLine` gains `merchantId?: MerchantId`, `merchantName?: string` and
    `siteHash?: string`. The reducers stamp them from the payload. They are
    optional only for type compatibility; after migration every line has
    `merchantId`.
  - `lineAdded`, `recipeLineAdded` and `basketReplaced` payloads gain `siteHash?: string`.
  - `lineAdded` and `recipeLineAdded` **no longer clear** the basket for another
    store. Merging (an existing line with the same key) only matches lines whose
    `merchantId` is the same.
  - `BasketState` keeps `merchantId`, `merchantName` and `merchantImageUrl`, now
    meaning **the store of the first line** (`null` when the basket is empty).
    The reducers recompute them after every change.
  - `type BasketStore = { merchantId: MerchantId; merchantName: string; siteHash?: string; outletId: number; lines: BasketLine[] }`.
  - `basketStores(lines: readonly BasketLine[]): BasketStore[]` (pure): grouped by
    `merchantId` in first-seen order; `outletId` comes from `decodeMerchantId`.
  - `selectBasketStores`: memoised.
  - New actions:
    - `storeLinesRemoved({ merchantId })`;
    - `linesRestored({ lines: BasketLine[] })`: merges each line by `merchantId`
      and `lineKey`, adding quantities;
    - `storeSiteHashResolved({ merchantId, siteHash })`.
  - `migrateBasket(state)` (pure): stamps the basket-level `merchantId` and
    `merchantName` onto lines that lack them. Used by a redux-persist `migrate`
    with root `version: 2`.
  - `isTableBasket(table, stores: readonly { merchantId }[])`: true only when
    `stores.length === 1` and that store is the table's. Mirrors the web's
    "every line is the table's store".
  - `basketSwitchPrompt`'s semantics are unchanged, still read from
    `basket.merchantId` (the first store). Its "Start new basket" confirmation
    dispatches `basketCleared()` before `add()`, because adding no longer clears.

- [ ] **Step 1: Write the failing tests** (`__tests__/basketStores.test.ts`):
  - `adding from a second store keeps the first store's lines`: two `lineAdded`
    calls with merchants `A` and `B` → `lines.length === 2`, and
    `basketStores(lines).map(s => s.merchantId)` is `['A','B']`.
  - `the same product in two stores stays two lines`.
  - `storeLinesRemoved removes only that store`: removing `A` leaves `B`'s lines,
    and `merchantId` becomes `'B'`.
  - `linesRestored merges with what is there`: a restored line with the same key
    adds its quantity; a new one is appended.
  - `migrateBasket stamps legacy lines`: a line without a store gets the
    basket's `merchantId` and `merchantName`.
  - `isTableBasket is false for a mixed basket`.
- [ ] **Step 2:** `npx jest __tests__/basketStores.test.ts` → FAIL (exports missing).
- [ ] **Step 3: Implement** the above.
  - The call sites in MerchantScreen and ProductScreen pass
    `siteHash: detail.siteHash` / `merchantDetail.siteHash`.
  - The dine-in readers (TableResumePrompt, BasketScreen) call `isTableBasket`
    with `selectBasketStores`.
  - In `store/index.ts`, set `version: 2` and add a `migrate` that applies
    `migrateBasket` to `state.basket`.
- [ ] **Step 4:** `npx jest` → all pass (update the existing `isTableBasket` call
  sites in tests).
- [ ] **Step 5: Commit:** `feat(basket): hold items from several stores, each line keeps its store`.

### Task 2: Promotions and pre-order checks per store

**Files:**
- Modify: `src/features/promotions/useBasketPromotions.ts`,
  `src/features/promotions/promotionEngine.ts`, `src/features/checkout/promotions.ts`,
  `src/features/checkout/preOrderChecks.ts`, `src/services/remote/gateway.ts`,
  `src/services/mock/handlers.ts`, `src/features/dineIn/usePlaceTableOrder.ts`
- Create: `src/features/basket/useStoreSiteHashes.ts`
- Test: `__tests__/promotionEngine.test.ts`, `__tests__/promotions.test.ts`,
  `__tests__/preOrderChecks.test.ts`

**Interfaces:**
- **Consumes:** `BasketStore` and `basketStores` (Task 1).
- **Produces:**
  - `storesPromotions(stores: readonly BasketStore[], lists: Record<MerchantId, RawPromotion[]>): PromotionMap | null`.
    It merges `basketPromotions(store.lines, lists[id], store.outletId)` across
    stores and returns null if any store's engine throws. Keys stay `lineKey`,
    which is unique across stores because product ids embed the merchant id.
  - The RTK endpoint `getStoresPromotions` (`promotions/for-stores`) takes
    `{ stores: { merchantId, siteHash, outletId }[] }` and returns
    `Record<MerchantId, RawPromotion[]>`. The gateway loops over the existing
    `promotions/list` logic; the mock answers `{}`.
  - `useBasketPromotions()`'s return shape is unchanged. It is `loading` until
    every store has a siteHash and its list, and `error` (with retry) if a list or
    a siteHash lookup fails.
  - `useStoreSiteHashes(): { status: 'ready'|'loading'|'error'; retry(): void }`.
    For each store without a `siteHash`, it fetches the merchant
    (`merchantsApi.endpoints.getMerchant.initiate`) and dispatches
    `storeSiteHashResolved`.
  - `validationBody(lines, enc, discounts)`: each line takes its own
    `line.siteHash!` and `enc(decodeMerchantId(line.merchantId!).outletID)`.
    `ValidateRequest` becomes `{ lines, discounts }`.
  - `runPreOrderChecks({ stores, isTable, now, discounts, menuCheck, validate, onPricesChanged })`:
    - runs `menuCheck` for every store, in order;
    - the first store with unavailable items or changed prices, or that is
      closed, stops the run with the existing `PRE_ORDER_TEXT` message (price
      changes are applied first);
    - then one `validate` call over all lines.
  - The table call passes `stores` with its one store.

- [ ] **Step 1: Write the failing tests:**
  - `storesPromotions keeps each store's discount on its own lines`: two stores,
    with a promotion list only for `A`; B's lines have no entry.
  - `validationBody sends each line's own siteHash and outlet`.
  - `runPreOrderChecks checks every store's menu`: two stores, and the second
    store's menu marks an item unavailable → `{ ok:false, message: PRE_ORDER_TEXT.unavailable }`,
    with `menuCheck` called for both and `validate` not called.
- [ ] **Step 2:** Run those files → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** `npx jest` → all pass.
- [ ] **Step 5: Commit:** `feat(checkout): promotions and basket checks per store`.

### Task 3: Order-in-progress rules (pure module)

**Files:**
- Create: `src/features/ordersInProgress/orderRules.ts`
- Test: `__tests__/orderRules.test.ts`

**Interfaces:**
- **Produces:**
  - Types:
    - `OrderStatus = 'pending'|'finalizing'|'confirmed'|'rejected'|'attention'`
    - `OrderItem = { key: string; name: string; qty: number; unitPrice: Money; amount: Money; line: BasketLine }`
    - `OrderInProgress = { key; siteHash; merchantId; storeName; salesOrderID; orderId; receiptCode; outletEnc; items: OrderItem[]; subtotal: number; tax: number; discount: number; deliveryFee: number; total: number; promoCodeIDs: string[]; savings: number; address: string; phone: string; status: OrderStatus; statusId: number | null; paymentDone: boolean; statusDone: boolean; error: string; createdAt: number; updatedAt: number }`
      - Money values are **euros** where they go to the backend (`total`,
        `discount`, `savings`, `subtotal`, `tax`), as `AmountToPay` is.
  - `orderKey(siteHash, orderId) = normaliseSiteHash(siteHash) + ':' + orderId`
  - `isOpen(o)`: the status is pending, finalizing or attention.
  - `findOrder(orders, event: HubEvent): OrderInProgress | null`: the same matching
    as the web's `CN`.
  - `applyStatus(o, statusId, now)`: returns the same object when `statusDone` or
    the `statusId` is unchanged.
  - `nextAction(o): 'pay-and-post' | 'post-rejected' | null`
  - `pruneOrders(orders, now)`: never drops an order with
    `paymentDone && !statusDone`.
  - `missedRejections(orders, logs: {orderId; siteHash; statusId}[], now): OrderInProgress[]`
    - It returns the changed copies: status `rejected`, `statusId` 11,
      `statusDone` true.
    - Only open orders without `paymentDone` change.
  - `stage(o, now): { id: 'pending'|'slow'|'finalizing'|'confirmed'|'rejected'|'attention'; step: number; failed?: boolean }`
    — the web's `RN`.
  - `scenarioOf(orders): 'waiting'|'completing'|'completed'|'cancelled'` — the web's `Ot`.
  - `sentAgo(createdAt, now): { key: 'justNow'|'minutesAgo'|'hoursAgo'; count: number }`
  - `restoreLines(o): BasketLine[]`: the lines with `qty > 0`, each with its quantity.

- [ ] **Step 1: Write the failing tests.** One `it` per function. Include:
  - `applyStatus ignores an event for a settled order` (scenario 7, its echo);
  - `pruneOrders keeps a paid-but-not-posted order after 3 days` (scenario 5, prune);
  - `missedRejections marks status 13 rejected` (scenario 6, its rule), and
    leaves an order with `paymentDone` alone;
  - `findOrder ignores another store's order with the same id`;
  - `findOrder matches when the event has no siteHash`;
  - `stage is slow after 10 minutes`;
  - `scenarioOf`, with one test per outcome.
- [ ] **Step 2:** `npx jest __tests__/orderRules.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Reuse `normaliseSiteHash`, `parseOrderAccepted`
  and the `STATUS_*` constants from `checkout/hubEvents.ts`. Keep that file.
- [ ] **Step 4:** The tests pass.
- [ ] **Step 5: Commit:** `feat(orders): rules for orders in progress, as the web keeps them`.

### Task 4: The ordersInProgress slice, persistence and migration

**Files:**
- Create: `src/features/ordersInProgress/ordersInProgressSlice.ts`
- Modify: `src/store/index.ts`, `src/store/sessionReset.ts` (only if it resets
  checkout; signing out does **not** drop orders in progress, which matches the
  web's localStorage)
- Test: `__tests__/ordersInProgressSlice.test.ts`

**Interfaces:**
- **Consumes:** Task 3's types and rules.
- **Produces:**
  - `ordersInProgressReducer`, with state `{ orders: OrderInProgress[] }`.
  - Actions:
    - `orderAdded(o)`: prepended, replacing the same key;
    - `orderUpdated({ key, changes })`: sets `updatedAt` to `Date.now()`;
    - `ordersReplaced(orders[])`;
    - `orderDismissed(key)`: only when not open.
  - Selectors: `selectOrdersInProgress`, `selectOpenOrders`.
  - `migrateCheckout(checkout: unknown, now): OrderInProgress[]`, mirroring the web's
    `buzztillWaitingCheckout` migration. Each old `StoreOrder` with an `orderId`
    becomes a snapshot:
    - `status`: `statusDone ? (statusId===11 ? 'rejected' : 'confirmed') : 'pending'`;
    - `paymentDone`, `statusDone` and `statusId` are kept;
    - `items` come from the old `lines`;
    - `storeName` comes from `merchantName`.
  - The root persist is `version: 2`, and its `migrate` runs both Task 1's
    `migrateBasket` and this conversion, then drops `checkout`.
  - The persist whitelist gains `ordersInProgress`.
  - `pruneOrders` is applied on rehydrate, from the persist `migrate`/transform
    or the runner's start (the runner start is fine, Task 5).

- [ ] **Step 1: Write the failing tests:**
  - `migrateCheckout keeps a paid order unposted`: `paymentDone:true,
    statusDone:false, statusId:6` → status `pending`, `paymentDone` true, and
    `nextAction` gives `'pay-and-post'`.
  - `orderDismissed keeps an open order`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implement.** Remove `checkout` from the root reducer.
  - Delete `checkoutSlice.ts`, `checkoutSteps.ts`, `useCheckoutRunner.ts`,
    `CheckoutRunner.tsx` and `activeOrder.ts`, with their tests
    (`checkoutFlow`, `activeOrder`).
  - Keep the `StoreOrder` type as a local type inside `migrateCheckout`.
  - `npx tsc --noEmit` lists the dangling imports. Fix them in Tasks 5–7 or stub
    them here: the files under Modify in Task 7 may be left failing tsc **only
    until Task 7**. Record that in the ledger.
- [ ] **Step 4:** `npx jest` → pass.
- [ ] **Step 5: Commit:** `feat(orders): persist orders in progress; carry over an order left mid-checkout`.

### Task 5: The runner — one listener, finishing each order

**Files:**
- Create: `src/features/ordersInProgress/orderRunner.ts` and
  `src/features/ordersInProgress/useOrderRunner.ts`
- Modify: `src/services/orderHub.ts` (add `onReconnected(cb)` and
  `isConnected()`; the simulation's `watch` stays), `src/App.tsx` (or wherever
  `CheckoutRunner` was mounted)
- Test: `__tests__/orderRunner.test.ts`

**Interfaces:**
- **Consumes:** Tasks 3–4. `checkoutApi.addPayment` and `postStatus`
  (`{siteHash, salesOrderID, total}` / `{siteHash, order: OrderRef, statusId, promotions:{ids,savings}}`).
  `ordersApi` `orders/history` is used for the logs.
- **Produces:**
  ```ts
  type RunnerDeps = {
    getOrders(): OrderInProgress[];
    dispatch(action): void;           // ordersInProgress actions only
    pay(o): Promise<void>; postStatus(o, statusId): Promise<void>;
    salesLogs(): Promise<{ orderId: number; siteHash: string; statusId: number }[]>;
    isSignedIn(): boolean;
    hub: { connect(): Promise<void>; disconnect(): void; subscribe(cb): () => void; onReconnected(cb): () => void; watch(o): void };
    toast(t: { key: string; type: 'info'|'success'|'error'; title: string; message: string }): void;
    now(): number;
  };
  createOrderRunner(deps): {
    start(): void; stop(): void;
    beginPlacing(): void; endPlacing(): void;
    addOrder(snapshot: Omit<OrderInProgress,'key'|'status'|'statusId'|'paymentDone'|'statusDone'|'error'|'createdAt'|'updatedAt'>): OrderInProgress;
    retry(key): void; catchUp(): Promise<void>;
    onEvent(raw: unknown): void;   // exposed for tests
  }
  ```
  - `processOrder` follows spec §listener exactly. The toast titles and messages
    are the web's `inProgress.toast.*`, with `no = receiptCode || orderId` and
    `store = storeName || 'The restaurant'`.
  - **Connection.** `syncConnection()` after every change:
    - connect when `placing>0 || some(isOpen)`, otherwise disconnect;
    - run `catchUp()` after a connect and on reconnect;
    - call `hub.watch` for each pending order (the dev simulation).
  - **`useOrderRunner()`** builds the deps from the store and RTK `initiate`
    calls, and creates the runner once.
    - It calls `catchUp()` when `AppState` becomes `active`.
    - It exposes the runner through `OrderRunnerContext`, with
      `useOrdersInProgress()` returning
      `{ orders, openOrders, placing, beginPlacing, endPlacing, addOrder, retry, dismiss, reorder }`.
    - `reorder(key)` dispatches `linesRestored(restoreLines(o))`, then
      `orderDismissed`, then the reordered toast. It is the only basket write
      reachable from this feature.

- [ ] **Step 1: Write the failing tests.** Use a fake hub and fake API counters,
  with a real `ordersInProgress` reducer via `configureStore` (with basket):
  - **Scenario 1:** `confirmed after accept, paid once, basket B untouched`.
  - **Scenario 4:** `rejected posts status, never pays`.
  - **Scenario 5:** `restart after payment posts status only`. Seed the store with
    `paymentDone:true, statusDone:false, statusId:6`, then call `start()` →
    `pay` is called 0 times and `postStatus` once.
  - **Scenario 6:** `catch-up marks status 13 rejected`, with the toast shown.
  - **Scenario 7:** `unknown order ignored; duplicate accept posts once`. Fire the
    same event twice synchronously → exactly 1 pay and 1 status.
  - **Scenario 8:** `early accept applied on addOrder`. Call `beginPlacing`, fire
    the event, then call `addOrder` → it ends `confirmed`.
  - **Attention:** `payment failure goes to attention and retry finishes it`.
  - Each test also asserts the `siteHash` and `total` that `pay` and
    `postStatus` received.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** `npx jest` → pass.
- [ ] **Step 5: Commit:** `feat(orders): one listener finishes each order on its own`.

### Task 6: Place order, store by store

**Files:**
- Create: `src/features/checkout/placeStoreOrders.ts`
- Modify: `src/features/checkout/usePlaceDeliveryOrder.ts`,
  `src/features/checkout/api/checkoutApi.ts` (`PlaceSaleRequest` keeps its
  shape; `PlacedSale` gains `subtotal`, `tax`, `discount`, `savings` and
  `promoCodeIDs`), and `src/services/remote/gateway.ts` + `mock/handlers.ts`
  (return those fields from the built payload)
- Test: `__tests__/placeStoreOrders.test.ts`

**Interfaces:**
- **Consumes:**
  - `basketStores` and `storeLinesRemoved` (Task 1);
  - `runPreOrderChecks` (Task 2);
  - the runner's `addOrder`, `beginPlacing` and `endPlacing` (Task 5).
- **Produces:**
  ```ts
  placeStoreOrders(deps: {
    stores: BasketStore[]; discounts: PromotionMap; address: DeliveryAddress;
    placeSale(store): Promise<PlacedSale>; saveDelivery(store, placed): Promise<{saved:boolean;message?:string}>;
    addOrder(snapshot): OrderInProgress; removeStore(merchantId): void;
  }): Promise<{ placed: OrderInProgress[]; failed: BasketStore[]; deliveryWarning?: string }>
  failureMessage(failed: BasketStore[], placedCount: number): string
  ```
  - **Failure message:**
    - Some orders placed: `Some of your orders were placed, but others failed: {{stores}}. Nothing has been charged for those. Tap retry to place the remaining ones.`
      Stores are joined with `', '`; a store with no name becomes `Store {{n}}`,
      where `n` is its 1-based index among the failed stores.
    - Nothing placed: `Something went wrong. Please try again.`
  - **`usePlaceDeliveryOrder`:**
    - Order of checks: signed in → address → phone (`^\+?[\d\s\-().]+$`, 7–15
      digits after trimming; messages
      `Please add a phone number so the restaurant and rider can reach you.` /
      `Please enter a valid phone number (digits only, with an optional +, 7 to 15 digits).`)
      → `beginPlacing` → `runPreOrderChecks` → `placeStoreOrders` → `endPlacing`
      in a `finally`.
    - A `useRef` re-entrancy guard.
    - On ≥1 placed: the toast `Order placed` / `Waiting for the restaurant. You can keep shopping.`,
      then navigate to `WaitingForRestaurant` with `{ keys }`.
    - It no longer blocks while orders wait.

- [ ] **Step 1: Write the failing tests:**
  - **Scenario 2:** `two stores make two sales and empty the basket`. Assert that
    `placeSale` was called with each store's `siteHash`, that `removeStore` was
    called for both, and that there are 2 orders.
  - **Scenario 3:** `a failed store keeps its lines and is named`. Store 2's
    `placeSale` rejects → its lines aren't removed, `failed` holds store 2, and
    `failureMessage` names it. A second call with only `failed` places only store 2.
  - `a SaveDelivery failure is a warning, the order stands`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** `npx jest` → pass.
- [ ] **Step 5: Commit:** `feat(checkout): place one order per store; failed stores stay in the basket`.

### Task 7: UI — list, pill, basket sections, after-order screen, toasts

**Files:**
- Create:
  - `src/components/ui/ToastHost.tsx` (`toastBus.show(t)`; keyed, so one key
    never shows twice);
  - `src/features/ordersInProgress/copy.ts` (every web string from spec §UI);
  - `src/features/ordersInProgress/components/OrdersInProgressList.tsx`;
  - `src/features/ordersInProgress/components/OrderInProgressRow.tsx`.
- Modify:
  - `src/features/basket/screens/BasketScreen.tsx`: one section per store with
    its subtotal; the list on top; the heading `Your basket · not ordered yet`
    when orders are in progress; the empty basket still shows the list.
  - `src/features/basket/components/BasketBar.tsx`: the pill shows with an empty
    basket when orders are open, reading
    `{{count}} order in progress`/`orders in progress`, or `Order update · tap to see`
    when an order is rejected or in attention.
  - `src/features/checkout/components/ActiveOrderBar.tsx`: becomes the Home
    summary of the open and answered orders, and opens the basket.
  - `src/features/checkout/screens/WaitingForRestaurantScreen.tsx`: params
    `{ keys: string[] }`, the scenario from `scenarioOf`, the copy from
    `checkout.scenario.*` and `inProgress.keepShopping`, and the buttons
    `Continue shopping` and `Go to my orders`.
  - `src/navigation/types.ts`, the App root (mount `ToastHost`), and
    `src/config/env.ts` (`supportEmail: ''`).
- **Row actions:**
  - Retry (attention).
  - Contact support (slow or attention), only when `env.supportEmail` is set; it
    opens `mailto:` with the subject `Order #<receipt>`.
  - Add items to basket and Dismiss (rejected).
  - Track order, which goes to My orders, and Dismiss (confirmed).
  - The list starts expanded when any order is `rejected` or `attention`.
  - "sent N min ago" refreshes every 30 s.

- [ ] **Step 1:** `npx tsc --noEmit` → 0 errors, `npx jest` → pass, and
  `npx eslint` on the changed files → no new errors.
- [ ] **Step 2: Device check (Android).**
  - Add items from two stores. The basket shows two sections, and the pill and
    list show correctly.
  - **Do not tap Place order.** Placing waits for the user's go-ahead.
- [ ] **Step 3: Commit:** `feat(orders): orders in progress in the basket and on Home, as on the web`.
