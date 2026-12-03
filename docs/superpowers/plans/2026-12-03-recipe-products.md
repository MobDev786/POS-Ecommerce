# Recipe Products Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customisable recipe products (remove optional ingredients, pick extras) on the product screen, in the basket and in the table order — exactly as the web storefront does.

**Architecture:** A `products/:id/recipe` app endpoint (gateway → `GetRecipeByProductID`, mock → `null`) returns a mapped `Recipe`. Pure functions turn the customer's choices into a recipe basket line plus one line per extra, keyed and hashed the web's way; a basket action merges them. The sale builder fills the recipe fields. The product screen reuses `OptionGroupBlock` for extra groups.

**Tech Stack:** React Native 0.87, Redux Toolkit / RTK Query, Jest.

**Spec:** `docs/superpowers/specs/2026-12-03-recipe-products-design.md`

## Global Constraints

- Mobile flow identical to the web storefront's (client rule).
- Extra price: `extraPrice > 0 ? extraPrice : the extra product's menu price`.
- Correlation id: `t = 7; for each char t = (t*31 + code) >>> 0; 10_000_000 + t % 89_999_999` over key `"<bareProductId>@<siteHash>:<bareOutletId>"` + (`"::" + sorted bare removed ingredient ids joined by "|"` when any). Extras are not part of the key.
- Summary / ProductNote: `[...extras.map(e => "+ " + name), ...removed.map(i => "No " + name.toLowerCase())].join(", ")`.
- App prices in cents; payload in euros. App product ids bare; suffix on the wire (`suffixId`).
- No live SelfCheckout / WaiterAlert calls during development.

## Review Focus

1. Same recipe product added twice with the same removals but different extras → one recipe line, extras accumulated (web behaviour), two extra lines.
2. Same product with different removals → two separate recipe lines, quantities independent.
3. Removing a recipe line (quantity → 0) removes its extra lines; changing one line's quantity never touches another line of the same product.
4. Basket saved before this change (lines without `recipe`) keeps working: keys, quantity changes, sale payload.
5. Required ingredient out of stock → cannot add; optional ingredient out of stock → still addable.

---

### Task 1: Recipe data

**Files:**
- Create: `src/services/remote/mappers/recipe.ts`, `__tests__/recipe.test.ts`
- Modify: `src/types/domain.ts` (recipe types), `src/services/remote/dto.ts` (`RecipeDto`), `src/services/remote/endpoints.ts` (`REMOTE.products.recipe` = `/Storefront/GetRecipeByProductID`, v1), `src/services/remote/gateway.ts` (`products/:id/recipe`), `src/services/mock/handlers.ts` (`products/:id/recipe` → `null`), `src/features/merchants/api/merchantsApi.ts` (`getRecipe`)

**Interfaces — Produces:**
- `RecipeIngredient = { id: string /* recipeIngredientID as received */; name: string; isRequired: boolean; inStock: boolean }`
- `RecipeExtraOption = { id: string /* recipeExtraItemID */; productId: string /* as received */; name: string; extraPrice: Money; price: Money; imageUrl: string; isAvailable: boolean }`
- `RecipeExtraGroup = { id: string; name: string; max: number /* Infinity when maxSelect <= 0 */; options: RecipeExtraOption[] }`
- `Recipe = { ingredients: RecipeIngredient[]; extraGroups: RecipeExtraGroup[]; isUnavailable: boolean }`
- `mapRecipe(dto: RecipeDto | null, menuPriceOf: (bareProductId: string) => Money | undefined): Recipe | null`
- `useGetRecipeQuery(productId: ProductId)` → `Recipe | null`

- [ ] **Step 1: tests** — `mapRecipe(null)` → `null`; empty ingredients and groups → `null`; groups and options sorted by `displayOrder`; `maxSelect 0` → `Infinity`; `extraPrice "1.50"` → 150; `extraPrice "0.00"` → menu price (Coke at 120) ; option `currentInventory 0` → `isAvailable false`; required ingredient with `currentInventory 0` → `isUnavailable true`, optional one → `false`; names trimmed.
- [ ] **Step 2: run** `npx jest __tests__/recipe.test.ts` — FAIL (module missing).
- [ ] **Step 3: implement** types, mapper, endpoint, gateway handler (decode the product id → merchant; siteHash + outlet + menu prices from the outlet's catalogue; suffixed `productID` / `outletID`), mock handler, RTK query.
- [ ] **Step 4: run** `npx jest` + `npx tsc --noEmit -p .` — PASS.
- [ ] **Step 5: commit** `feat(recipes): load a product's recipe from the storefront`

### Task 2: Recipe basket lines

**Files:**
- Create: `src/features/basket/recipeLines.ts`, `__tests__/recipeLines.test.ts`
- Modify: `src/features/basket/basketSlice.ts`

**Interfaces — Consumes:** `Recipe*` (Task 1). **Produces:**
- `BasketLine.recipe?: { key: string; correlationId: number; removedIngredientIds: string[]; extras: SelectedRecipeExtra[] }`
- `BasketLine.recipeExtra?: { parentKey: string; correlationId: number; recipeExtraItemId: string }`
- `SelectedRecipeExtra = { productId: string; name: string; recipeExtraItemId: string; quantity: number; extraPrice: Money; price: Money }`
- `recipeCorrelationId(key: string): number`
- `recipeLineKey(productId: ProductId, siteHash: string, outletId: number | string, removedIngredientIds: readonly string[]): string`
- `recipeSummary(extras: readonly { name: string }[], removed: readonly { name: string }[]): string`
- `buildRecipeAdd(input: { product: Product; merchantId: MerchantId; siteHash: string; outletId: number; recipe: Recipe; removedIds: readonly string[]; extraIds: readonly string[]; quantity: number }): { line: BasketLine; extraLines: BasketLine[] }`
- `lineKey(line: BasketLine): string` (recipe → `r:<key>`, extra → `x:<parentKey>:<bare item id>`, else `p:<productId>|<optionsSummary ?? ''>`)
- actions `recipeLineAdded({ merchantId, merchantName, merchantImageUrl, line, extraLines })`; `lineQuantityChanged` accepts optional `key` (matched with `lineKey`; without it, by productId as today); a recipe line reaching 0 removes lines whose `recipeExtra.parentKey` is its key.

- [ ] **Step 1: tests** — hash vectors from the web function: `"31@D5FaTazsmwM^:1"` → 18348271, `"31@D5FaTazsmwM^:1::72|71"` → 52764973, `"35@D5FaTazsmwM^:1::95"` → 45268418; key sorts and strips suffixes; summary `"+ Fries, No tomato"`; `buildRecipeAdd` prices the recipe line at the product price and each extra line at the option price, quantity = recipe quantity; Review Focus 1–4 through the reducer.
- [ ] **Step 2: run** — FAIL.
- [ ] **Step 3: implement.**
- [ ] **Step 4: run** `npx jest` + tsc — PASS.
- [ ] **Step 5: commit** `feat(recipes): recipe and extra lines in the basket, keyed like the web`

### Task 3: Recipe fields in the table order

**Files:** Modify `src/services/remote/mappers/sale.ts`, `__tests__/sale.test.ts`

**Interfaces — Consumes:** `BasketLine.recipe`, `BasketLine.recipeExtra` (Task 2).

- [ ] **Step 1: tests** — recipe line: `isRecipeProduct true`, `recipeLineCorrelationID` = its id, `removedRecipeIngredientIDs` as received, `selectedRecipeExtras` `[{ productID, productName, recipeExtraItemID, quantity, extraPrice, price }]` in euros, `ProductNote` = summary; recipe line with no choices → `isRecipeProduct false`, correlation `null`; extra line: `isRecipeExtra true`, correlation, `recipeExtraItemID`, `E_ProductID` suffixed extra product; plain lines unchanged.
- [ ] **Step 2: run** — FAIL. **Step 3: implement.** **Step 4: run** — PASS.
- [ ] **Step 5: commit** `feat(recipes): send recipe lines and extras in the table order`

### Task 4: Product screen and basket

**Files:**
- Create: `src/features/merchants/components/RecipeIngredients.tsx`, `src/features/merchants/hooks/useRecipeSelection.ts`
- Modify: `src/features/merchants/screens/ProductScreen.tsx`, `src/features/basket/screens/BasketScreen.tsx` (key-based quantity), `src/features/merchants/screens/MerchantScreen.tsx` (key-less quantity unchanged), `src/features/dineIn/arrivalBasket.ts` (keep recipe / extra line prices)

- [ ] **Step 1: tests** — `useRecipeSelection` pure helpers: toggling a required ingredient is ignored; `max 1` group replaces; `max 2` stops at 2; unavailable option ignored; unit price = product + chosen extras; arrival reconcile keeps a recipe line's and an extra line's price.
- [ ] **Step 2: run** — FAIL. **Step 3: implement** — ingredients as chips (optional ones toggle "No …"), extra groups through `OptionGroupBlock` (mapped to `ProductOptionGroup`, `minSelections 0`, subtitle "Choose 1 (optional)" / "Choose up to N"), loading placeholder and Retry, unavailable message disables Add; Add dispatches `recipeLineAdded` when a recipe exists. Basket rows use `lineKey` for keys and quantity changes; extra rows read "Extra · <recipe name>".
- [ ] **Step 4: verify** tsc, eslint, jest; device: Cheese Burger → remove Onions, pick Fries → basket shows "Cheese Burger — + Fries, No onions" and a "Fries" extra line; add again plain-removals → separate line; table basket total correct. No live order.
- [ ] **Step 5: commit** `feat(recipes): customise recipe products on the product screen`
