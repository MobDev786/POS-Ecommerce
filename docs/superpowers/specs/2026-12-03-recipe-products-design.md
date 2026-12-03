# Recipe products — design

**Status:** for approval · **Branch:** `feature/dine-in-table-ordering` · **Rule from the client:** the mobile flow is the same as the web storefront's.

## Intent

Restaurant items built from a recipe (burgers, wraps, sandwiches) can be customised: remove optional ingredients, pick extras. This applies to every order — table (self checkout) and delivery. The web storefront already does this; the app copies its behaviour and its order format exactly, so the POS sees the same thing from both.

## What the backend gives (verified live, mc outlet: 16 of 94 products are recipes)

`POST /Storefront/GetRecipeByProductID` (v1), body `{ productID, outletID, siteHash }`, ids suffixed (`suffixId`).

- `data: null` → a plain product. There is **no** recipe flag in the catalogue, so the app asks when a product opens.
- `ingredients[]`: `recipeIngredientID`, `productName`, `isRequired`, `currentInventory`, …
- `extraGroups[]`: `recipeExtraGroupID`, `groupName`, `maxSelect`, `displayOrder`, `items[]` (`recipeExtraItemID`, `productID`, `productName`, `extraPrice`, `displayOrder`, `currentInventory`).
- `relatedProducts[]`: **not used** — the web does not show them.

## Behaviour (as the web)

**Product screen**
- Loads the recipe; while loading shows a placeholder; on error a Retry. A recipe "is ready" when it has ingredients or extra groups; otherwise the product behaves as today.
- **Ingredients:** all listed as chips; only `isRequired: false` ones can be toggled to "removed".
- **Unavailable:** if any *required* ingredient has `currentInventory <= 0`, the item can't be added.
- **Extra groups:** sorted by `displayOrder`, options likewise. `max = maxSelect > 0 ? maxSelect : unlimited`. `max 1` → tapping replaces the choice ("Choose 1 (optional)"); otherwise toggle up to `max` ("Choose up to N"). An option with `currentInventory <= 0` is disabled, "Out of stock".
- **Extra price:** `extraPrice > 0 ? extraPrice : the extra product's own menu price` (so a 0.00 Coke costs a Coke). Shown as "+€x.xx".
- **Unit price** = product price + chosen extras' prices.
- **Summary** for the basket: `+ Fries`, `No tomato` (lowercase), joined.

**Basket**
- A recipe line's identity is product + outlet + the sorted removed ingredient ids (the web's key; extras are **not** part of it). Adding the same product with the same removals merges into that line and adds the new extras' quantities to its extras.
- `recipeLineCorrelationID` = the web's hash of that key: `t = 7; for each char: t = (t*31 + code) >>> 0; id = 10_000_000 + t % 89_999_999`. Key: `"<bareProductId>@<siteHash>:<bareOutletId>"`, plus `"::" + sortedRemovedIds.join('|')` when anything was removed. Only set when something was removed or added.
- Each chosen extra is **also its own basket line**: `isRecipeExtra`, linked to the recipe line by the correlation id, priced at the extra price above, quantity = the recipe line's quantity added.
- The recipe line's own price excludes the extras (they're charged on their lines). Removing a recipe line removes its extra lines.

**Table order (SelfCheckout)** — per line, as the web's sale builder:
- recipe line: `isRecipeProduct: true`, `recipeLineCorrelationID`, `selectedRecipeExtras: [{ productID, productName, recipeExtraItemID, quantity, extraPrice, price }]`, `removedRecipeIngredientIDs: [recipeIngredientID…]`.
- extra line: `E_ProductID` = the extra product, `isRecipeExtra: true`, `recipeLineCorrelationID`, `recipeExtraItemID`.
- Plain lines unchanged.

**Delivery orders:** the same product screen and basket. Delivery checkout is still answered by mock data (no backend order API yet), so recipe choices reach a restaurant only on table orders until that API exists.

## Non-goals

Related products; sizes/bases/toppings (the web's other, non-recipe customisation — not in this backend's data); editing a line's choices from the basket.

## Left to the builder

Component layout and copy beyond the web's labels above; where the recipe query lives (a `products/:id/recipe` app endpoint through the gateway, mock handler returning `null` or a fixture).
