import en from '../src/i18n/locales/en.json';
import appEn from '../src/i18n/locales/app/en.json';
import { DISH_CATEGORIES, ESSENTIAL_TILES } from '../src/features/home/homeContent';

// Node's file functions, typed here: the project has no Node types.
declare const __dirname: string;
const fs = require('fs') as {
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(
    dir: string,
    options: { withFileTypes: true },
  ): { name: string; isDirectory(): boolean }[];
};
const path = require('path') as { join(...parts: string[]): string };

const strings = { ...en, app: appEn } as unknown as Record<string, unknown>;

const lookup = (key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      strings,
    );

/** A key exists when it has a string, or the _one/_other pair a count picks from. */
const hasString = (key: string) =>
  typeof lookup(key) === 'string' ||
  (typeof lookup(`${key}_one`) === 'string' &&
    typeof lookup(`${key}_other`) === 'string');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

function keysUsedIn(dir: string): string[] {
  const used = new Set<string>();
  for (const file of sourceFiles(dir)) {
    for (const match of fs
      .readFileSync(file, 'utf8')
      .matchAll(/\bt\(\s*'([A-Za-z0-9_.]+)'/g)) {
      used.add(match[1]);
    }
  }
  return [...used];
}

describe('translation keys', () => {
  it.each(['dineIn', 'checkout', 'basket', 'ordersInProgress', 'orders', 'home', 'merchants', 'search', 'promotions', 'account', 'addresses', 'auth', 'reservations'])(
    'has an English string for every key %s asks for',
    feature => {
      const used = keysUsedIn(path.join(__dirname, '../src/features', feature));
      expect(used.length).toBeGreaterThan(0);
      expect(used.filter(key => !hasString(key))).toEqual([]);
    },
  );

  it.each(['services', 'components', 'navigation', 'utils'])(
    'has an English string for every key src/%s asks for',
    dir => {
      const used = keysUsedIn(path.join(__dirname, '../src', dir));
      expect(used.filter(key => !hasString(key))).toEqual([]);
    },
  );

  it('keeps app-only strings under app, never clashing with the web files', () => {
    expect((en as Record<string, unknown>).app).toBeUndefined();
  });

  it('has the keys the home screen builds from its tiles', () => {
    const built = [
      ...DISH_CATEGORIES.map(dish => `app.home.dish.${dish.key}`),
      ...ESSENTIAL_TILES.map(tile => `app.home.essential.${tile.slug}`),
      ...['fast', 'quality', 'fresh', 'nearby'].flatMap(key => [
        `app.home.features.${key}`,
        `app.home.features.${key}Text`,
      ]),
      'app.home.places',
      'restaurantPage.home',
      'app.nav.markets',
      'app.nav.orders',
      'app.nav.account',
    ];
    expect(built.filter(key => !hasString(key))).toEqual([]);
  });
});
