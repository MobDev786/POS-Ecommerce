import i18n from '../src/i18n/setup';
import {
  addressSchema,
  fieldError,
  formErrors,
  reservationDetailsSchema,
  signInSchema,
  signUpDetailsSchema,
  signUpEmailSchema,
} from '../src/utils/validationSchema';

const details = (overrides: Record<string, string> = {}) => ({
  firstName: 'Maria',
  lastName: 'Borg',
  countryIso: 'MT',
  phone: '79123456',
  password: 'longenough',
  confirmPassword: 'longenough',
  ...overrides,
});

const address = (overrides: Record<string, unknown> = {}) => ({
  id: 'a1',
  label: '',
  recipientName: '',
  recipientPhone: '',
  addressLine1: '12 Triq il-Kbira',
  addressLine2: '',
  city: '',
  postalCode: '',
  notes: '',
  latitude: null,
  longitude: null,
  isDefault: false,
  ...overrides,
});

describe('validation schemas', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('sign in: asks for the email and the password', () => {
    expect(formErrors(signInSchema, { email: '', password: '' })).toEqual({
      email: 'Please enter your email.',
      password: 'Please enter your password.',
    });
    expect(fieldError(signInSchema, 'email', { email: 'nope', password: 'x' })).toBe(
      'Enter a valid email address, like name@example.com.',
    );
    expect(formErrors(signInSchema, { email: ' a@b.co ', password: 'x' })).toEqual({});
  });

  it('sign in: a password of only spaces is not a password', () => {
    expect(fieldError(signInSchema, 'password', { email: 'a@b.co', password: '   ' })).toBe(
      'Please enter your password.',
    );
  });

  it('sign up: checks the email step on its own', () => {
    expect(fieldError(signUpEmailSchema, 'email', { email: '' })).toBe('Please enter your email.');
    expect(formErrors(signUpEmailSchema, { email: 'name@example.com' })).toEqual({});
  });

  it('sign up: accepts complete details', () => {
    expect(formErrors(signUpDetailsSchema, details())).toEqual({});
  });

  it('sign up: names one problem per field, the first that applies', () => {
    expect(
      formErrors(signUpDetailsSchema, details({ firstName: ' ', lastName: '', phone: '', password: '', confirmPassword: '' })),
    ).toEqual({
      firstName: 'Please enter your first name.',
      lastName: 'Please enter your last name.',
      phone: 'Phone number is required',
      password: 'Please enter your password.',
      confirmPassword: 'Please confirm your password.',
    });
  });

  it('sign up: a short password, and a confirmation that differs', () => {
    expect(fieldError(signUpDetailsSchema, 'password', details({ password: 'short' }))).toBe(
      'Password must be at least 8 characters',
    );
    expect(fieldError(signUpDetailsSchema, 'confirmPassword', details({ confirmPassword: 'different' }))).toBe(
      "Passwords don't match.",
    );
  });

  it("sign up: reads the phone against the picked country's code", () => {
    expect(fieldError(signUpDetailsSchema, 'phone', details({ phone: '12' }))).toBe('Enter a valid phone number');
  });

  it('reservation: needs a name and a phone of 8 digits or more', () => {
    expect(formErrors(reservationDetailsSchema, { fullName: '', phone: '123' })).toEqual({
      fullName: 'Please enter your full name.',
      phone: 'Enter a valid phone number',
    });
    expect(formErrors(reservationDetailsSchema, { fullName: 'Maria Borg', phone: '+356 7912 3456' })).toEqual({});
  });

  it('address: needs the street; the phone is optional but must be 7 to 15 digits', () => {
    expect(formErrors(addressSchema, address())).toEqual({});
    expect(formErrors(addressSchema, address({ addressLine1: '  ' }))).toEqual({
      addressLine1: i18n.t('app.addresses.addressMissing'),
    });
    expect(fieldError(addressSchema, 'recipientPhone', address({ recipientPhone: '123456' }))).toBe(
      i18n.t('app.addresses.phoneInvalid'),
    );
    expect(fieldError(addressSchema, 'recipientPhone', address({ recipientPhone: '+356 (79) 12-34.56' }))).toBeUndefined();
  });

  it('follows a language change made after the schemas were built', async () => {
    await i18n.changeLanguage('de');
    const de = require('../src/i18n/locales/de.json');
    expect(fieldError(signInSchema, 'password', { email: '', password: '' })).toBe(de.login.enterPassword);
  });
});
