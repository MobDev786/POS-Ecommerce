import i18n from '../src/i18n/setup';
import { localisePromotion } from '../src/features/home/promotionCopy';
import { HERO_PROMOTIONS, QUICK_PROMOTIONS } from '../src/services/remote/staticContent';

describe('localisePromotion', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('keeps the English copy as loaded', () => {
    for (const promotion of [...HERO_PROMOTIONS, ...QUICK_PROMOTIONS]) {
      const shown = localisePromotion(promotion);
      expect([shown.eyebrow, shown.title, shown.subtitle, shown.ctaLabel]).toEqual([
        promotion.eyebrow,
        promotion.title,
        promotion.subtitle,
        promotion.ctaLabel,
      ]);
    }
  });

  it("uses the web's words in another language", async () => {
    await i18n.changeLanguage('de');
    const hero = localisePromotion(HERO_PROMOTIONS[0]);
    expect(hero.title).not.toBe(HERO_PROMOTIONS[0].title);
    expect(hero.ctaLabel).toBe(require('../src/i18n/locales/de.json').home.hero.cta);
  });

  it('leaves a promotion it does not know alone', () => {
    const other = { ...HERO_PROMOTIONS[0], id: 'from_the_backend', title: 'Server words' };
    expect(localisePromotion(other)).toBe(other);
  });
});
