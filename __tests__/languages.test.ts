import {
  DEFAULT_LANG,
  isRtl,
  languageInfo,
  LANGUAGES,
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
  it('offers the web’s 51 languages, English first and by default', () => {
    expect(LANGUAGES).toHaveLength(51);
    expect(LANGUAGES[0].code).toBe('en');
    expect(DEFAULT_LANG).toBe('en');
    expect(SUPPORTED_LANGS).toContain('mt');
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
    expect(Object.keys(LOCALE_LOADERS).sort()).toEqual(SUPPORTED_LANGS.filter(c => c !== 'en').sort());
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
    expect(matchLanguage('iw-IL')).toBe('he');
    expect(matchLanguage('in-ID')).toBe('id');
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
    expect(pickStartLanguage(null, ['sw-KE', 'ur-PK', 'en-US'])).toBe('ur');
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
    expect(sections[1].items).toHaveLength(51 - 4);
    expect(sections[1].items.some(l => l.code === 'fr')).toBe(false);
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
