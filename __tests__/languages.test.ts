import {
  DEFAULT_LANG,
  isRtl,
  languageInfo,
  LANGUAGES,
  OFFERED_LANGUAGES,
  SUPPORTED_LANGS,
} from '../src/i18n/languages';
import { matchLanguage, pickStartLanguage } from '../src/i18n/deviceLanguage';
import { directionChange } from '../src/i18n/direction';
import { foldText, languageSections } from '../src/i18n/languagePicker';
import { LOCALE_LOADERS } from '../src/i18n/locales';

// Node's file functions, typed here: the project has no Node types.
declare const __dirname: string;
const fs = require('fs') as {
  existsSync(file: string): boolean;
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(dir: string): string[];
};
const path = require('path') as { join(...parts: string[]): string };

describe('languages', () => {
  it('keeps the web’s 51 languages, English first and by default', () => {
    expect(LANGUAGES).toHaveLength(51);
    expect(LANGUAGES[0].code).toBe('en');
    expect(DEFAULT_LANG).toBe('en');
    expect(SUPPORTED_LANGS).toContain('mt');
  });

  it("offers Europe's languages plus Arabic, Chinese, Russian and Turkish", () => {
    expect([...SUPPORTED_LANGS].sort()).toEqual(
      [
        'en', 'sq', 'hy', 'bg', 'hr', 'cs', 'da', 'nl', 'et', 'fi', 'fr', 'ka', 'de', 'el', 'hu', 'is', 'ga', 'it',
        'lv', 'lt', 'lb', 'mk', 'mt', 'no', 'pl', 'pt', 'ro', 'sr', 'sk', 'sl', 'es', 'sv', 'uk',
        'ar', 'zh', 'ru', 'tr',
      ].sort(),
    );
    expect(OFFERED_LANGUAGES.map(l => l.code)).toEqual(SUPPORTED_LANGS);
  });

  it('keeps the others hidden: not picked from the phone, a saved one falls back', () => {
    for (const code of ['am', 'bn', 'he', 'hi', 'id', 'ja', 'ko', 'ms', 'ml', 'fa', 'ta', 'th', 'ur', 'vi']) {
      expect(SUPPORTED_LANGS).not.toContain(code);
      expect(languageInfo(code)?.hidden).toBe(true);
    }
    expect(matchLanguage('hi-IN')).toBeNull();
    expect(matchLanguage('tr-TR')).toBe('tr');
    expect(pickStartLanguage('ur', ['ur-PK', 'de-DE'])).toBe('de');
    expect(pickStartLanguage('ur', ['ur-PK'])).toBe('en');
  });

  it('lists only offered languages in the picker', () => {
    const codes = languageSections({ query: '', current: 'en', deviceTags: ['ja-JP'], nameIn: () => '' }).flatMap(
      section => section.items.map(item => item.code),
    );
    expect(codes).toHaveLength(SUPPORTED_LANGS.length);
    expect(codes).not.toContain('ja');
  });

  it('reads Arabic, Hebrew, Persian and Urdu right to left, and nothing else', () => {
    expect(LANGUAGES.filter(l => isRtl(l.code)).map(l => l.code).sort()).toEqual(['ar', 'fa', 'he', 'ur']);
    expect(isRtl('xx')).toBe(false);
  });

  it('knows a language by its code', () => {
    expect(languageInfo('de')).toMatchObject({ native: 'Deutsch', english: 'German' });
    expect(languageInfo('xx')).toBeNull();
  });

  it('has a file for every language, and a loader for every one but English', () => {
    const dir = path.join(__dirname, '../src/i18n/locales');
    for (const { code } of LANGUAGES) {
      expect(fs.existsSync(path.join(dir, `${code}.json`))).toBe(true);
    }
    // Hidden languages keep their files, so they are quick to offer again.
    expect(Object.keys(LOCALE_LOADERS).sort()).toEqual(
      LANGUAGES.map(l => l.code).filter(c => c !== 'en').sort(),
    );
  });

  it('loads a language file when asked', () => {
    const de = LOCALE_LOADERS.de() as { callWaiter: Record<string, string> };
    expect(typeof de.callWaiter.welcomeTitle).toBe('string');
  });
});

describe('matchLanguage', () => {
  it('matches a device tag to an app language by its language part', () => {
    expect(matchLanguage('de-DE')).toBe('de');
    expect(matchLanguage('en_US')).toBe('en');
    expect(matchLanguage('zh-Hans-CN')).toBe('zh');
    expect(matchLanguage('MT')).toBe('mt');
  });

  it('maps the codes Android and others use for the same language', () => {
    expect(matchLanguage('nb-NO')).toBe('no');
    expect(matchLanguage('nn')).toBe('no');
  });

  it('has no match for a language the app does not offer, or for nothing', () => {
    expect(matchLanguage('sw-KE')).toBeNull();
    expect(matchLanguage('')).toBeNull();
  });
});

describe('pickStartLanguage', () => {
  it('keeps a language the customer chose', () => {
    expect(pickStartLanguage('fr', ['de-DE'])).toBe('fr');
  });

  it('otherwise takes the first phone language the app offers', () => {
    expect(pickStartLanguage(null, ['sw-KE', 'tr-TR', 'en-US'])).toBe('tr');
  });

  it('falls back to English', () => {
    expect(pickStartLanguage(null, ['sw-KE'])).toBe('en');
    expect(pickStartLanguage('xx', [])).toBe('en');
  });
});

describe('directionChange', () => {
  it('asks for a restart when the language reads the other way from the layout', () => {
    expect(directionChange('ar', false)).toBe('rtl');
    expect(directionChange('en', true)).toBe('ltr');
  });

  it('needs nothing when the layout already reads the right way', () => {
    expect(directionChange('ur', true)).toBeNull();
    expect(directionChange('de', false)).toBeNull();
  });
});

describe('languageSections', () => {
  const names = (code: string) => (code === 'de' ? 'Allemand' : '');

  it('suggests the current language, then the phone’s, at most 4, and lists the rest under All', () => {
    const sections = languageSections({
      query: '',
      current: 'fr',
      deviceTags: ['de-DE', 'fr-FR', 'sw', 'it', 'es', 'pt'],
      nameIn: names,
    });
    expect(sections.map(s => s.id)).toEqual(['suggested', 'all']);
    expect(sections[0].items.map(l => l.code)).toEqual(['fr', 'de', 'it', 'es']);
    expect(sections[1].items).toHaveLength(SUPPORTED_LANGS.length - 4);
    expect(sections[1].items.some(l => l.code === 'fr')).toBe(false);
  });

  it('lists Maltese first under All, the rest in their usual order', () => {
    const [, all] = languageSections({ query: '', current: 'en', deviceTags: [], nameIn: () => '' });
    expect(all.items.slice(0, 3).map(l => l.code)).toEqual(['mt', 'sq', 'ar']);
    expect(all.items.filter(l => l.code === 'mt')).toHaveLength(1);
  });

  it('keeps Maltese in Suggested, not repeated under All, when it is chosen', () => {
    const [suggested, all] = languageSections({ query: '', current: 'mt', deviceTags: [], nameIn: () => '' });
    expect(suggested.items.map(l => l.code)).toEqual(['mt']);
    expect(all.items[0].code).toBe('en');
    expect(all.items.some(l => l.code === 'mt')).toBe(false);
  });

  it('names each language in the current language when it can, else in English', () => {
    const [suggested] = languageSections({ query: '', current: 'fr', deviceTags: ['de'], nameIn: names });
    const de = suggested.items.find(l => l.code === 'de')!;
    expect(de.secondary).toBe('Allemand');
    const fr = suggested.items.find(l => l.code === 'fr')!;
    expect(fr.secondary).toBe('French');
  });

  it('searches native, English and local names and codes, ignoring accents, word starts first', () => {
    const [results] = languageSections({ query: 'francais', current: 'en', deviceTags: [], nameIn: () => '' });
    expect(results.id).toBe('results');
    expect(results.items.map(l => l.code)).toEqual(['fr']);

    // "Arabic" starts with "ar"; "Bulgarian" only has it inside, so it comes later.
    const [ar] = languageSections({ query: 'ar', current: 'en', deviceTags: [], nameIn: () => '' });
    const codes = ar.items.map(l => l.code);
    expect(codes).toContain('bg');
    expect(codes.indexOf('ar')).toBeLessThan(codes.indexOf('bg'));
  });

  it('returns an empty result for a search nothing matches', () => {
    const [results] = languageSections({ query: 'zzzz', current: 'en', deviceTags: [], nameIn: () => '' });
    expect(results.items).toEqual([]);
  });

  it('folds accents and case', () => {
    expect(foldText('Français ČEŠTINA')).toBe('francais cestina');
  });
});
