# Promotions: design

**Date:** 2026-12-04

**Source:** the web team's promotions brief, pasted into the conversation on 2026-12-04. The web's live bundle is `order.dakarpos.com/assets/index-BtNl6itX.js`.

## Intent

Promotions apply automatic discounts. The phone works them out exactly as the web does, with the POS engine the web copied, and the backend checks them before the order is placed. A discount the app works out differently is refused by the backend, so the order fails. That makes getting the cents exactly right the whole job.

## What was decided

- **The engine is the web's own code**, taken unchanged from the live bundle: `buildGenericCartPromotionMap` (minified as `k4`) and `mapCartForPromotions` (`w4`). The user chose this ("use the bundle engine for now"). The readable source files will replace it later, unchanged in behaviour.
- **Store 348 checks** (siteHash `ya4qiSVBBQo+KIObs6LsQrYzNtCiwk2N`, outlet 1). The backend's validator and the bundle engine agree on both:
  - product 51 × 1 at 303000: "Sep Offer", 151500 off;
  - × 3: "Adv Promo", 30300 off.
- **Only `isEveryone` promotions apply.** There is no promo code and no customer group, the same as on the web.
- **Basket lines keep the product's `categoryId`**, as the web team asked. None of store 348's promotions uses product rules, so no discount changes today.

## Behaviour

1. **Load.** The basket screen loads the basket store's promotions with `GET /Storefront/GetEcommerceSalePromotionDetails/{enc(outlet)}?siteHash=`.
   - The list is parsed like the web's `extractList`, and `isActive === false` is dropped.
   - The app's basket holds one store and outlet, so there is one group.
   - It is fetched fresh each time the basket opens.
   - While it loads, Place order shows a spinner and is disabled.
   - If it fails, the screen shows "Couldn't load promotions" with a Retry button, and Place order stays disabled.
2. **Calculate.** Calling `k4(w4(items), promos, { selectedOutlet: { id: outletId }, getIsTaxExclusive: true })` gives the discounts.
   - Each basket line is one engine item, keyed by the app's `lineKey`. Recipe extras are their own items, as on the web.
   - `basePrice` is the line's unit price in euros.
   - Amounts come back in euros and are stored as integer cents.
3. **Show.**
   - **Basket line:** the original price struck through, the new price, and the promotion's name or names.
   - **Totals:** Subtotal, then "You saved" in green, then Delivery, then VAT included (on the discounted amount), then Total = subtotal − discount + delivery.
   - **Floating basket bar:** the discounted total, once promotions have loaded. Before that it shows the undiscounted total.
4. **Validate.** `ValidateEcommercePromotions` sends `clientDiscount` = each line's discount in euros, and `clientTotalDiscount` = their sum. A refusal shows `data.errors` and stops the order.
5. **Sale** (delivery `PostMainSale` and table `SelfCheckout`):
   - **Per line:** `SalesItemDiscount` = amount; `DiscountIsPercentage` = `!!discountPercentage`; `Promotions` = `[{ E_PromotionID, PromotionName, DiscountAmount, IsPercentage, DiscountPercentage }]`, using the line's primary promotion.
   - **Order totals:** the existing builder already subtracts the discount (`TotalDiscount`, `SalesOrderDiscountPrice`, `TotalSavings`, `TotalPrice`).
6. **Status.** `PostMainSaleStatus` sends `PromoCodeID` = the primary promotion id of every discounted line, and `TotalSavings` = the discount.
7. **My orders.** The detail screen adds a "Discount" total row when any item has a discount.

## Non-goals

- Promo codes and customer groups.
- Promotion badges on the menu.
- Several stores in one basket: the app's basket is one store.
- The non-working "Promo code" field on the basket screen is removed, since codes aren't supported (my call).

## Left to the builder

- Copying the engine: its file sits outside lint and prettier, with a `.d.ts` beside it.
- The RTK Query wiring.
- Where discounts travel through the persisted checkout state.
