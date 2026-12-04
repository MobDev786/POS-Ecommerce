# Promotions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Work out promotion discounts on the phone with the web's engine, show them in the basket, and carry them through validation, the sale, the status call and My orders.

**Architecture:**
- The web bundle's engine is kept unchanged in a `.js` file, behind a typed wrapper (`promotionEngine.ts`) that converts the app's basket lines and money (cents).
- Promotions come through a gateway read, `promotions/list`.
- A hook, `useBasketPromotions`, gives screens a status, the per-line discounts and the total.
- Discounts travel in the persisted checkout state to the sale and status calls.

**Tech Stack:** React Native 0.87, RTK Query, Jest.

**Spec:** docs/superpowers/specs/2026-12-04-promotions-design.md

## Global Constraints

- The engine code is the bundle's, byte for byte. The only addition is the export line. No reformatting.
- Money in the app is integer cents. The engine, validation and sale use euros (`cents / 100`).
- Only the read calls `GetEcommerceSalePromotionDetails` and `ValidateEcommercePromotions` may run live. There are no live order calls.
- Android only. Don't run prettier on existing files.

## Review Focus

1. **Promotions still loading or failed:** Place order must be disabled. A sale with zero discounts must never go out when the store has promotions.
2. **A promotion list from the backend with `data: null`, a nested `data.data`, or `isActive: false` entries:** parsed like the web's `extractList`. No crash.
3. **Discounts computed for one basket, then the basket changes before Place order:** the discounts sent must match the lines sent. Both come from the same render and are passed together.
4. **An order resumed after an app restart:** the persisted checkout state still carries the discounts to the sale and status calls. A state persisted before this change has none and is treated as none.
5. **A line with quantity changed to 0, or recipe extras:** keys must match between the engine map, validation and the sale.

---

### Task 1: Engine and wrapper

**Files:**
- Create: `src/features/promotions/webEngine.js`, `src/features/promotions/webEngine.d.ts`, `src/features/promotions/promotionEngine.ts`, `src/services/mock/promotionsSample.ts` (the store 348 response)
- Modify: `.eslintignore` or the eslint config, `.prettierignore`
- Test: `__tests__/promotionEngine.test.ts`

**Produces:**
- `type LinePromotion = { id: string; name: string; amount: Money; percentage: number; names: string[] }`
- `type PromotionMap = Record<string, LinePromotion>`, keyed by `lineKey(line)`
- `extractPromotionList(response: unknown): RawPromotion[]`
- `basketPromotions(lines: readonly BasketLine[], promotions: readonly RawPromotion[], outletId: number): PromotionMap`
- `discountTotal(map: PromotionMap): Money`

Steps (red, then green):
1. **Tests:**
   - The store 348 sample, one line of product 51 at 30300000 cents, quantity 1, gives "Sep Offer", 15150000, percentage 50.
   - Quantity 3 gives "Adv Promo", 3030000.
   - No promotions gives `{}`.
   - `extractPromotionList` flattens an array of envelopes, reads `data.promotions` and `data.data`, and drops `isActive: false`.
   - A promotion from another outlet (`outletIDs: [2]`) doesn't apply on outlet 1.
2. **Implement:**
   - Copy the bundle from `function g4(` up to `const a0=`, then add `export { k4, w4 };`.
   - Write the wrapper: each line becomes `{ qty, product: { id: lineKey, productId: bareId, basePrice: unitPrice / 100, name, categoryID } }`, and amounts come back as `Math.round(amount * 100)`.
3. Run `npx jest __tests__/promotionEngine.test.ts`. Commit.

### Task 2: Loading promotions

**Files:**
- Modify: `endpoints.ts` (already has `promotions.forOutlet`), `gateway.ts`, `mock/handlers.ts`
- Create: `src/features/promotions/api/promotionsApi.ts`, `src/features/promotions/useBasketPromotions.ts`
- Test: `__tests__/routes.test.ts`, `__tests__/promotionEngine.test.ts`

**Produces:**
- `promotions/list`, GET, with `{ siteHash, outletId }`, giving `RawPromotion[]`. The mock answers `[]`.
- `useGetPromotionsQuery`
- `useBasketPromotions(): { status: 'loading' | 'error' | 'ready'; byLine: PromotionMap; discount: Money; retry(): void }`
- Pure `promotionsStatus({ isLoading, isError, hasStore })`, tested.

Steps:
1. **Route tests:** both transports answer the route. The gateway calls `forOutlet` with the encoded outlet in the path and `siteHash` in the query; this is checked against the endpoint path through a mocked `remoteRequest`, or by testing a pure `promotionsPath(outletId, siteHash, enc)`.
2. Implement. The hook reads the basket, the siteHash (from the table session or the merchant query) and the outlet, queries with `refetchOnMountOrArgChange`, and memoises `basketPromotions`.
3. Run the tests. Commit.

### Task 3: Payloads carry the discounts

**Files:**
- Modify: `src/features/checkout/promotions.ts` (`validationBody`), `mappers/sale.ts` (`buildSalePayload`), `mappers/orderCalls.ts` (`statusBody`), `preOrderChecks.ts` (`ValidateRequest` gains `discounts: PromotionMap`)
- Test: `__tests__/promotions.test.ts`, `__tests__/sale.test.ts`, `__tests__/orderCalls.test.ts`

**Produces:**
- `validationBody(lines, siteHash, outletId, enc, discounts?)`
- `buildSalePayload(lines, outletId, uuid?, discounts?)`
- `statusBody(order, statusId, enc?, promo?: { ids: string[]; savings: number })`

Tests (all in euros):
- **Validation:** the line's `clientDiscount` is 151500 and `clientTotalDiscount` is 151500.
- **Sale:** the line's `SalesItemDiscount` is 151500, with `DiscountIsPercentage: true` and `Promotions[0]` = `{ E_PromotionID, PromotionName: 'Sep Offer', DiscountAmount: 151500, IsPercentage: true, DiscountPercentage: 50 }`. `TotalDiscount` is 151500, and `AmountToPay` = 303000 − 151500.
- **Status:** `PromoCodeID` lists the ids, and `TotalSavings` = savings.
- **Without discounts:** every payload is unchanged.

### Task 4: Through checkout

**Files:**
- Modify: `checkoutSlice.ts` (`checkoutStarted` takes `promotions?: PromotionMap`, kept in state with `{}` by default), `checkoutApi.ts` (`PlaceSaleRequest` and `StatusRequest` gain discounts), `useCheckoutRunner.ts`, gateway `orders/sale` and `orders/status`, `usePlaceDeliveryOrder.ts`, `usePlaceTableOrder.ts`, the dineIn API and the gateway's table order
- Test: `__tests__/checkoutFlow.test.ts`

**Tests:**
- `checkoutStarted` with promotions keeps them.
- A state without the field reads as `{}` through `selectCheckoutPromotions`.

The order hooks take `discounts` from `useBasketPromotions` (passed in by the footers), use it to validate, then hand it to `checkoutStarted` or `sendTableOrder`.

### Task 5: Basket, bar and footers

**Files:**
- Modify: `BasketScreen.tsx`, `BasketBar.tsx`, `DeliveryOrderFooter.tsx`, `TableOrderFooter.tsx`
- `categoryId`: the `Product` domain type, `mappers/catalogue.ts`, `BasketLine`, and the add-to-basket sites (MerchantScreen, ProductScreen and `recipeLines.buildRecipeAdd`)

**Behaviour:**
- **Basket line:** the struck original price, the new price, and the names in green.
- **Totals:** "You saved", and a total with the discount taken off.
- **Footer:** Place order disabled unless the status is `ready`. "Loading promotions…" while loading. "Couldn't load promotions" with Retry on error.
- **Bar:** shows the discounted total when ready.
- The promo-code field is removed.

**Test:** add `categoryId` to the catalogue mapper test. Then check on the device with store 348.

### Task 6: My orders discount row

**Files:**
- Modify: `OrderDetailScreen.tsx`, `customerOrder` helpers
- Test: `__tests__/salesLogs.test.ts`

**Produces:** `orderDiscount(order): Money`, the sum of the items' discounts. The detail screen shows a "Discount −€X" row when it is above 0.
