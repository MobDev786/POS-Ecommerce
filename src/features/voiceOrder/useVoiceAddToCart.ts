import { useCallback, useRef, useState } from 'react';

import { showDialog } from '../../components/ui';
import { t } from '../../i18n/setup';
import { decodeMerchantId } from '../../services/remote/mappers/common';
import { useAppDispatch } from '../../store/hooks';
import type { MerchantDetail, ProductId, Recipe } from '../../types';
import { basketReplaced } from '../basket/basketSlice';
import { useBasketSwitchGuard } from '../dineIn/useBasketSwitchGuard';
import { merchantsApi } from '../merchants/api/merchantsApi';
import { closedStoreNotice } from '../merchants/openingText';
import { buildVoiceBasket } from './voiceBasket';
import type { VoiceItem } from './voiceOrderTypes';

/** Every item's recipe (cached by the API). One that fails to load is ordered as it is, as on the product screen. */
function useRecipeLoader() {
  const dispatch = useAppDispatch();
  return useCallback(
    async (ids: readonly ProductId[]): Promise<Map<ProductId, Recipe | null>> => {
      const entries = await Promise.all(
        ids.map(async id => {
          const request = dispatch(merchantsApi.endpoints.getRecipe.initiate(id));
          try {
            return [id, await request.unwrap()] as const;
          } catch {
            return [id, null] as const;
          } finally {
            request.unsubscribe();
          }
        }),
      );
      return new Map(entries);
    },
    [dispatch],
  );
}

/**
 * Add to cart from the voice review: the order takes the basket's place
 * (what was there is replaced, as asked). A closed store refuses, a table
 * order at another restaurant asks first, and items that can't be ordered
 * now are left out with a word about them.
 */
export function useVoiceAddToCart(detail: MerchantDetail | undefined, onAdded: () => void) {
  const dispatch = useAppDispatch();
  const guardBasketSwitch = useBasketSwitchGuard();
  const loadRecipes = useRecipeLoader();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const addToCart = useCallback(
    async (items: readonly VoiceItem[]) => {
      if (!detail || running.current) {
        return;
      }
      const closed = closedStoreNotice(detail.merchant);
      if (closed) {
        showDialog(closed.title, closed.opens ?? undefined);
        return;
      }

      running.current = true;
      setBusy(true);
      const ordered = items.filter(item => item.quantity > 0);
      const ids = [...new Set(ordered.flatMap(item => (item.productId ? [item.productId] : [])))];
      const recipes = await loadRecipes(ids);
      running.current = false;
      setBusy(false);

      const menu = [...detail.popular, ...detail.sections.flatMap(section => section.products)];
      const { lines, unavailable } = buildVoiceBasket({
        items: ordered,
        products: menu,
        recipes,
        merchantId: detail.merchant.id,
        siteHash: detail.siteHash ?? '',
        outletId: decodeMerchantId(detail.merchant.id).outletID,
      });
      const notAdded = unavailable.length > 0 ? t('app.voiceOrder.notAdded', { items: unavailable.join(', ') }) : null;
      if (lines.length === 0) {
        if (notAdded) {
          showDialog(notAdded);
        }
        return;
      }

      guardBasketSwitch(detail.merchant.id, () => {
        dispatch(
          basketReplaced({
            merchantId: detail.merchant.id,
            merchantName: detail.merchant.name,
            merchantImageUrl: detail.merchant.imageUrl,
            siteHash: detail.siteHash,
            lines,
          }),
        );
        onAdded();
        if (notAdded) {
          showDialog(notAdded);
        }
      });
    },
    [detail, dispatch, guardBasketSwitch, loadRecipes, onAdded],
  );

  return { addToCart, busy };
}
