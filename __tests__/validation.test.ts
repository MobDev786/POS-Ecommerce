import i18n from '../src/i18n/setup';
import { passwordStrengthLabel, scorePassword } from '../src/utils/validation';

describe('password strength', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it("speaks the web's English", () => {
    expect(passwordStrengthLabel(0)).toBe('');
    expect(passwordStrengthLabel(4)).toBe('Strength: Strong');
  });

  it('scores length first, then mixed case and digits or symbols', () => {
    expect(scorePassword('')).toBe(0);
    expect(scorePassword('abcdefgh')).toBe(1);
    expect(scorePassword('abcdefghijkl')).toBe(2);
    expect(scorePassword('Abcdefghijk1')).toBe(4);
  });
});
