import { flagCountry, LanguageFlagSvg } from '../src/i18n/languageFlags';
import { LANGUAGES } from '../src/i18n/languages';

describe('language flags (as on the web)', () => {
  it('gives every language the web offers a flag', () => {
    for (const language of LANGUAGES) {
      expect([language.code, flagCountry(language.code)]).toEqual([language.code, expect.stringMatching(/^[a-z]{2}$/)]);
      expect(LanguageFlagSvg(language.code)).not.toBeNull();
    }
  });

  it("uses the web's country for each language", () => {
    expect(flagCountry('en')).toBe('gb');
    expect(flagCountry('ar')).toBe('sa');
    expect(flagCountry('ur')).toBe('pk');
    expect(flagCountry('ml')).toBe('in');
    expect(flagCountry('am')).toBe('et');
    expect(flagCountry('sv')).toBe('se');
  });

  it('has no flag for a language it does not know', () => {
    expect(flagCountry('xx')).toBeNull();
    expect(LanguageFlagSvg('xx')).toBeNull();
  });
});
