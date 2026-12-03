import { quickAddAction } from '../src/features/merchants/quickAdd';

describe('quickAddAction', () => {
  it('opens the product for a restaurant item, which may have recipe choices', () => {
    expect(quickAddAction('restaurant')).toBe('open-product');
  });

  it('adds a market item straight to the basket', () => {
    expect(quickAddAction('market')).toBe('add');
  });
});
