import appEn from '../src/i18n/locales/app/en.json';
import { APP_LOCALE_LOADERS } from '../src/i18n/appLocales';
import { LOCALE_LOADERS } from '../src/i18n/locales';
import i18n, { t } from '../src/i18n/setup';

type Tree = { [key: string]: string | Tree };

const flatten = (tree: Tree, prefix = ''): Record<string, string> =>
  Object.entries(tree).reduce<Record<string, string>>((all, [key, value]) => {
    if (typeof value === 'string') {
      all[prefix + key] = value;
    } else {
      Object.assign(all, flatten(value, `${prefix}${key}.`));
    }
    return all;
  }, {});

const placeholders = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(match => match[1]).sort();

const english = flatten(appEn as Tree);
const PLURAL = /_(zero|one|two|few|many|other)$/;
const pluralBases = [...new Set(Object.keys(english).filter(key => PLURAL.test(key)).map(key => key.replace(PLURAL, '')))];
const plainKeys = Object.keys(english).filter(key => !PLURAL.test(key));

/** The plural forms a whole-number count can pick in this language. */
const formsFor = (language: string) => {
  const rules = new Intl.PluralRules(language);
  const forms = new Set<string>();
  for (let count = 0; count <= 1000; count++) {
    forms.add(rules.select(count));
  }
  return [...forms];
};

const languages = Object.keys(LOCALE_LOADERS);

describe('app strings in every language', () => {
  it('has an app file for every language the web has', () => {
    expect(languages.filter(language => !APP_LOCALE_LOADERS[language])).toEqual([]);
  });

  describe.each(Object.keys(APP_LOCALE_LOADERS))('%s', language => {
    const strings = flatten(APP_LOCALE_LOADERS[language]() as Tree);

    it('has every plain string, with the same placeholders', () => {
      const problems = plainKeys.flatMap(key => {
        const text = strings[key];
        if (typeof text !== 'string' || !text.trim()) {
          return [`missing ${key}`];
        }
        const want = placeholders(english[key]);
        const got = placeholders(text);
        return JSON.stringify(want) === JSON.stringify(got) ? [] : [`${key}: {{${got}}} for {{${want}}}`];
      });
      expect(problems).toEqual([]);
    });

    it('has every plural form a count can pick, keeping the other placeholders', () => {
      const problems = pluralBases.flatMap(base => {
        const want = placeholders(english[`${base}_other`]).filter(name => name !== 'count');
        return formsFor(language).flatMap(form => {
          const text = strings[`${base}_${form}`];
          if (typeof text !== 'string' || !text.trim()) {
            return [`missing ${base}_${form}`];
          }
          const got = placeholders(text).filter(name => name !== 'count');
          return JSON.stringify(want) === JSON.stringify(got) ? [] : [`${base}_${form}: {{${got}}} for {{${want}}}`];
        });
      });
      expect(problems).toEqual([]);
    });

    it('has nothing English lacks', () => {
      const known = new Set([...plainKeys, ...pluralBases]);
      expect(Object.keys(strings).filter(key => !known.has(key.replace(PLURAL, '')))).toEqual([]);
    });
  });

  it('shows the app strings in the chosen language', async () => {
    await i18n.changeLanguage('de');
    try {
      expect(t('app.orders.waiting')).not.toBe(english['orders.waiting']);
      expect(t('orders.status.all')).toBe('Alle');
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
