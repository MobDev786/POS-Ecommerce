import i18n from '../src/i18n/setup';
import { basketFlow, merchantFlow, orderFlow, orderText, RETAIL_KEYS } from '../src/features/orders/orderFlow';

describe('orderFlow', () => {
  it('treats cafés and restaurants as food', () => {
    expect(orderFlow(4)).toBe('food');
    expect(orderFlow(20)).toBe('food');
  });

  it('treats every other business type as a shop', () => {
    expect(orderFlow(13)).toBe('retail');
    expect(orderFlow(7)).toBe('retail');
    expect(orderFlow(30)).toBe('retail');
  });

  it('keeps the food wording when the type is not known', () => {
    expect(orderFlow(undefined)).toBe('food');
    expect(orderFlow(null)).toBe('food');
    expect(orderFlow(0)).toBe('food');
  });

  it('reads the type from a merchant id', () => {
    expect(merchantFlow('13.349.512')).toBe('retail');
    expect(merchantFlow('20.12.40')).toBe('food');
    expect(merchantFlow('')).toBe('food');
    expect(merchantFlow(undefined)).toBe('food');
  });

  it('says shop only when every order in the basket is from a shop', () => {
    expect(basketFlow(['retail', 'retail'])).toBe('retail');
    expect(basketFlow(['retail', 'food'])).toBe('food');
    expect(basketFlow([])).toBe('food');
  });
});

describe('orderText', () => {
  afterEach(() => i18n.changeLanguage('en'));

  it('keeps the restaurant wording for food orders', () => {
    expect(orderText('inProgress.theRestaurant', 'food')).toBe('The restaurant');
    expect(orderText('tracking.stage.preparing', 'food')).toBe('Kitchen');
  });

  it('says store, and picking, for shop orders', () => {
    expect(orderText('inProgress.theRestaurant', 'retail')).toBe('The store');
    expect(orderText('tracking.stage.preparing', 'retail')).toBe('Picking');
    expect(orderText('orders.notice.delivered', 'retail')).toBe('Enjoy your order!');
  });

  it('uses the shared wording when a line is the same for shops', () => {
    expect(orderText('tracking.stage.ready', 'retail')).toBe('Packed');
  });

  it('fills in values', () => {
    expect(orderText('inProgress.stage.pending', 'retail')).toBe('Waiting for the store');
  });

  it('has the shop wording in the chosen language', () => {
    i18n.changeLanguage('de');
    expect(orderText('inProgress.theRestaurant', 'retail')).not.toBe('The store');
    expect(orderText('inProgress.theRestaurant', 'retail')).not.toBe(orderText('inProgress.theRestaurant', 'food'));
  });

  it('has every shop line in every language', () => {
    const loaders: Record<string, () => unknown> = require('../src/i18n/appLocales').APP_LOCALE_LOADERS;
    const files = { en: require('../src/i18n/locales/app/en.json'), ...Object.fromEntries(Object.entries(loaders).map(([language, load]) => [language, load()])) };
    expect(Object.keys(files).length).toBe(51);
    for (const [language, file] of Object.entries(files)) {
      for (const key of RETAIL_KEYS) {
        const line = `retail.${key}`.split('.').reduce<any>((node, part) => node?.[part], file);
        expect([language, key, typeof line === 'string' && line.length > 0]).toEqual([language, key, true]);
      }
    }
  });
});
