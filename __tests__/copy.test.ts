import i18n from '../src/i18n/setup';
import { CHECKOUT, IN_PROGRESS } from '../src/features/ordersInProgress/copy';

describe('order copy', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('reads the web English wording', () => {
    expect(IN_PROGRESS.title).toBe('Orders in progress');
    expect(IN_PROGRESS.pill(1)).toBe('1 order in progress');
    expect(IN_PROGRESS.pill(3)).toBe('3 orders in progress');
    expect(IN_PROGRESS.toast.confirmedTitle('42')).toBe('Order #42 confirmed');
    expect(CHECKOUT.partialFailed('A, B')).toContain('others failed: A, B.');
    expect(CHECKOUT.storeN(2)).toBe('Store 2');
  });

  it('follows a language change made after it was loaded', async () => {
    await i18n.changeLanguage('de');
    expect(IN_PROGRESS.title).toBe('Bestellungen in Bearbeitung');
    expect(IN_PROGRESS.stage.pending).toBe('Warten auf das Restaurant');
    expect(IN_PROGRESS.pill(2)).toBe('2 Bestellungen in Bearbeitung');
    expect(CHECKOUT.placedTitle).toBe('Bestellung aufgegeben');
    expect(CHECKOUT.scenario.waiting.title).toBe('Warten auf das Restaurant…');
  });

  it('finds a string for every fixed field', () => {
    const leaves = (node: object): unknown[] =>
      Object.values(node).flatMap(value =>
        typeof value === 'object' && value !== null ? leaves(value) : [value],
      );
    const texts = leaves({ IN_PROGRESS, CHECKOUT }).filter(value => typeof value === 'string');
    expect(texts.length).toBeGreaterThan(30);
    expect(texts.filter(text => /^(inProgress|checkout)\./.test(text as string))).toEqual([]);
  });
});
