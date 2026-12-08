import i18n from '../src/i18n/setup';
import {
  compose,
  email,
  matches,
  minLength,
  passwordStrengthLabel,
  phoneNumber,
  required,
} from '../src/utils/validation';

describe('validation messages', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it("speaks the web's English", () => {
    expect(required('login.enterPassword')('')).toBe('Please enter your password.');
    expect(email('')).toBe('Please enter your email.');
    expect(email('nope')).toBe('Enter a valid email address, like name@example.com.');
    expect(email('a@b.co')).toBeUndefined();
    expect(phoneNumber('12')).toBe('Enter a valid phone number');
    expect(minLength(8, 'app.form.passwordLength')('short')).toBe('Password must be at least 8 characters');
    expect(matches('password', 'app.form.confirmRequired', 'signupFlow.mismatch')('x', { password: 'y' })).toBe(
      "Passwords don't match.",
    );
    expect(compose(required('login.enterPassword'))('ok')).toBeUndefined();
    expect(passwordStrengthLabel(0)).toBe('');
    expect(passwordStrengthLabel(4)).toBe('Strength: Strong');
  });

  it('follows a language change made after the rules were built', async () => {
    const rule = required('login.enterPassword');
    await i18n.changeLanguage('de');
    const de = require('../src/i18n/locales/de.json');
    expect(rule('')).toBe(de.login.enterPassword);
    expect(email('nope')).toBe(de.signupFlow.emailInvalid);
  });
});
