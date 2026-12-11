import { basketReducer, basketReplaced, type BasketLine } from '../src/features/basket/basketSlice';
import {
  deliverySwitchDestination,
  planArrivalBasket,
  sameOutlet,
  shouldOfferTableResume,
} from '../src/features/dineIn/arrivalBasket';
import type { TableSession } from '../src/features/dineIn/dineInSlice';
import type { MerchantId, Product, ProductId } from '../src/types';

const mid = (id: string) => id as MerchantId;
const pid = (id: string) => id as ProductId;

const line = (productId: string, extra: Partial<BasketLine> = {}): BasketLine => ({
  productId: pid(productId),
  name: `Item ${productId}`,
  imageUrl: '',
  unitPrice: 1000,
  quantity: 1,
  ...extra,
});

const product = (id: string, price: number, stock = 5): Product =>
  ({ id: pid(id), merchantId: mid(id.split('|')[0]), name: id, price, stock }) as Product;

describe('sameOutlet', () => {
  it('matches on store and outlet, whatever business type the id was reached under', () => {
    expect(sameOutlet(mid('4.351.1'), mid('20.351.1'))).toBe(true);
  });

  it('differs on another outlet or another store', () => {
    expect(sameOutlet(mid('4.351.1'), mid('4.351.2'))).toBe(false);
    expect(sameOutlet(mid('4.351.1'), mid('4.12.1'))).toBe(false);
  });
});

describe('planArrivalBasket', () => {
  it('clears a basket that also holds another store’s items', () => {
    const plan = planArrivalBasket(
      {
        merchantId: mid('4.351.1'),
        merchantName: 'mc',
        lines: [
          line('4.351.1|10', { merchantId: mid('4.351.1'), merchantName: 'mc' }),
          line('4.348.7|3', { merchantId: mid('4.348.7'), merchantName: 'Kebab' }),
        ],
      },
      mid('4.351.1'),
      [],
    );
    expect(plan).toEqual({ kind: 'cleared', from: 'Kebab' });
  });

  const arrival = mid('4.351.1');
  const menu = [product('4.351.1|10', 2373), product('4.351.1|11', 2966)];

  it('leaves an empty basket alone', () => {
    const plan = planArrivalBasket({ merchantId: null, merchantName: null, lines: [] }, arrival, menu);
    expect(plan).toEqual({ kind: 'keep' });
  });

  it("clears another outlet's basket and names it for the notice", () => {
    const plan = planArrivalBasket(
      { merchantId: mid('4.12.1'), merchantName: 'Pizza Place', lines: [line('4.12.1|7')] },
      arrival,
      menu,
    );
    expect(plan).toEqual({ kind: 'cleared', from: 'Pizza Place' });
  });

  it("keeps the same outlet's items under this menu's ids, with its current price and stock", () => {
    const plan = planArrivalBasket(
      {
        merchantId: mid('20.351.1'),
        merchantName: 'mc',
        lines: [line('20.351.1|10', { quantity: 2, unitPrice: 2000 })],
      },
      arrival,
      menu,
    );
    expect(plan).toEqual({
      kind: 'reconciled',
      lines: [
        line('4.351.1|10', { name: 'Item 20.351.1|10', quantity: 2, unitPrice: 2373, stock: 5 }),
      ],
      removed: [],
    });
  });

  it('drops items this outlet no longer sells and lists them', () => {
    const plan = planArrivalBasket(
      {
        merchantId: arrival,
        merchantName: 'mc',
        lines: [line('4.351.1|11'), line('4.351.1|99', { name: 'Old special' })],
      },
      arrival,
      menu,
    );
    expect(plan).toEqual({
      kind: 'reconciled',
      lines: [line('4.351.1|11', { unitPrice: 2966, stock: 5 })],
      removed: ['Old special'],
    });
  });

  it('matches products whose backend ids carry a different random suffix per fetch', () => {
    const fresh = [product('4.351.1|35&&_f7d2-c6c5-406c-9bb7-d2a6a89975f8', 2373)];
    const plan = planArrivalBasket(
      {
        merchantId: arrival,
        merchantName: 'mc',
        lines: [line('4.351.1|35&&_0a1b-1111-2222-3333-444455556666', { name: 'Grilled Sandwich' })],
      },
      arrival,
      fresh,
    );
    expect(plan).toEqual({
      kind: 'reconciled',
      lines: [
        line('4.351.1|35&&_f7d2-c6c5-406c-9bb7-d2a6a89975f8', {
          name: 'Grilled Sandwich',
          unitPrice: 2373,
          stock: 5,
        }),
      ],
      removed: [],
    });
  });

  it('keeps the price chosen with options, since the menu price excludes them', () => {
    const plan = planArrivalBasket(
      {
        merchantId: arrival,
        merchantName: 'mc',
        lines: [line('4.351.1|10', { optionsSummary: 'Large', unitPrice: 3000 })],
      },
      arrival,
      menu,
    );
    expect(plan.kind === 'reconciled' && plan.lines[0].unitPrice).toBe(3000);
  });
});

describe('basketReplaced', () => {
  it('sets the merchant and lines in one step', () => {
    const state = basketReducer(
      undefined,
      basketReplaced({
        merchantId: mid('4.351.1'),
        merchantName: 'mc',
        merchantImageUrl: 'img',
        lines: [line('4.351.1|10')],
      }),
    );
    expect(state.merchantId).toBe('4.351.1');
    expect(state.merchantName).toBe('mc');
    // Each line keeps its store.
    expect(state.lines).toEqual([{ ...line('4.351.1|10'), merchantId: '4.351.1', merchantName: 'mc' }]);
  });

  it('empties the basket when no lines remain', () => {
    const state = basketReducer(
      undefined,
      basketReplaced({ merchantId: mid('4.351.1'), merchantName: 'mc', merchantImageUrl: '', lines: [] }),
    );
    expect(state.merchantId).toBeNull();
    expect(state.lines).toEqual([]);
  });
});

describe('shouldOfferTableResume', () => {
  const table = { tableId: 39 } as TableSession;
  const tableUrl = 'https://order.dakarpos.com/mt?storeid=351&outletid=1&tableid=39';

  it('asks on a normal launch while a table is active', () => {
    expect(shouldOfferTableResume(table, null)).toBe(true);
    expect(shouldOfferTableResume(table, 'buzztill://home')).toBe(true);
  });

  it('stays quiet without a table, or when a table link opened the app', () => {
    expect(shouldOfferTableResume(null, null)).toBe(false);
    expect(shouldOfferTableResume(table, tableUrl)).toBe(false);
  });
});

describe('deliverySwitchDestination', () => {
  it('goes home when the basket is empty', () => {
    expect(deliverySwitchDestination(0)).toBe('home');
  });

  it('goes to the basket to carry on with the order when it has items', () => {
    expect(deliverySwitchDestination(2)).toBe('basket');
  });
});

describe('planArrivalBasket with recipe lines', () => {
  const recipeLine = line('4.351.1|31', {
    unitPrice: 800,
    recipe: { key: '31@S:1', correlationId: null, removedIngredientIds: [], removedIngredientNames: [], extras: [] },
  });
  const extraLine = line('4.351.1|2', {
    unitPrice: 150,
    recipeExtra: { parentKey: '31@S:1', correlationId: 1, recipeExtraItemId: '150' },
  });

  it("keeps a recipe line's and an extra line's own price", () => {
    const plan = planArrivalBasket(
      { merchantId: mid('4.351.1'), merchantName: 'mc', lines: [recipeLine, extraLine] },
      mid('4.351.1'),
      [product('4.351.1|31', 900), product('4.351.1|2', 250)],
    );
    expect(plan.kind === 'reconciled' && plan.lines.map(l => l.unitPrice)).toEqual([800, 150]);
  });

  it('drops the extras of a recipe line the menu no longer sells', () => {
    const plan = planArrivalBasket(
      { merchantId: mid('4.351.1'), merchantName: 'mc', lines: [recipeLine, extraLine] },
      mid('4.351.1'),
      [product('4.351.1|2', 250)],
    );
    expect(plan).toEqual({ kind: 'reconciled', lines: [], removed: [recipeLine.name] });
  });
});
