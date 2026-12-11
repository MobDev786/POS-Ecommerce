/**
 * Every form's rules, as Yup schemas, in one place: sign-in, the two steps of
 * sign-up, the reservation details and a delivery address.
 *
 * Messages are functions that read their key when a rule fails, so a schema
 * built once still answers in whichever language is chosen at the time.
 */
import { object, ref, string, ValidationError, type AnyObjectSchema } from 'yup';

import { t } from '../i18n/setup';
import { DEFAULT_COUNTRY, PHONE_COUNTRIES, phoneProblem } from './phone';

/** A message read when it is shown, not when the schema is built. */
const say = (key: string, options?: Record<string, unknown>) => () => t(key, options);

// Deliberately permissive: the server is the real authority on deliverability,
// and over-strict client regexes reject valid addresses.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Something other than spaces; the value itself is left as typed. */
const filled = (key: string) =>
  string()
    .default('')
    .test('filled', say(key), value => String(value ?? '').trim().length > 0);

const emailField = string()
  .default('')
  .trim()
  .required(say('login.enterEmail'))
  .matches(EMAIL_PATTERN, say('signupFlow.emailInvalid'));

const PASSWORD_LENGTH = 8;

/** The country picked beside a phone field, by ISO code. */
export const countryOf = (iso: string) =>
  PHONE_COUNTRIES.find(country => country.iso === iso) ?? DEFAULT_COUNTRY;

const PHONE_MESSAGES = { required: 'app.form.phoneRequired', invalid: 'app.form.phoneInvalid' } as const;

export const signInSchema = object({
  email: emailField,
  password: filled('login.enterPassword'),
});

export const signUpEmailSchema = object({
  email: emailField,
});

export const signUpDetailsSchema = object({
  firstName: filled('app.form.firstNameRequired'),
  lastName: filled('app.form.lastNameRequired'),
  countryIso: string().default(DEFAULT_COUNTRY.iso),
  /** The digits typed after the picked country's code. */
  phone: string()
    .default('')
    .test('phone', function check(value) {
      const problem = phoneProblem(countryOf(this.parent.countryIso).code, value ?? '');
      return problem ? this.createError({ message: t(PHONE_MESSAGES[problem]) }) : true;
    }),
  password: filled('login.enterPassword').min(
    PASSWORD_LENGTH,
    say('app.form.passwordLength', { count: PASSWORD_LENGTH }),
  ),
  confirmPassword: string()
    .default('')
    .required(say('app.form.confirmRequired'))
    .oneOf([ref('password')], say('signupFlow.mismatch')),
});

export const reservationDetailsSchema = object({
  fullName: filled('app.form.fullNameRequired'),
  phone: string()
    .default('')
    .test('phone', function check(value) {
      const digits = String(value ?? '').replace(/\D/g, '').length;
      if (digits === 0) {
        return this.createError({ message: t('app.form.phoneRequired') });
      }
      return digits >= 8 ? true : this.createError({ message: t('app.form.phoneInvalid') });
    }),
});

const ADDRESS_PHONE_PATTERN = /^\+?[\d\s\-().]+$/;

/**
 * A street line, and a phone of 7 to 15 digits if one is given. An empty phone
 * is filled from the account when the order is placed; a guest has no
 * account yet, so the form does not ask them for one.
 */
export const addressSchema = object({
  addressLine1: filled('app.addresses.addressMissing'),
  recipientPhone: string()
    .default('')
    .test('phone', say('app.addresses.phoneInvalid'), value => {
      const phone = String(value ?? '').trim();
      if (!phone) {
        return true;
      }
      const digits = phone.replace(/\D/g, '').length;
      return ADDRESS_PHONE_PATTERN.test(phone) && digits >= 7 && digits <= 15;
    }),
});

/** Every field's first problem, by field; empty when the values pass. */
export function formErrors<TValues extends object>(
  schema: AnyObjectSchema,
  values: TValues,
): Partial<Record<keyof TValues, string>> {
  try {
    schema.validateSync(values, { abortEarly: false });
    return {};
  } catch (error) {
    if (!(error instanceof ValidationError)) {
      throw error;
    }
    const errors: Partial<Record<keyof TValues, string>> = {};
    const failures = error.inner.length > 0 ? error.inner : [error];
    for (const failure of failures) {
      const field = failure.path as keyof TValues | undefined;
      if (field !== undefined && errors[field] === undefined) {
        errors[field] = failure.message;
      }
    }
    return errors;
  }
}

/** One field's first problem, or undefined when it passes. */
export function fieldError<TValues extends object>(
  schema: AnyObjectSchema,
  field: keyof TValues & string,
  values: TValues,
): string | undefined {
  if (!(field in schema.fields)) {
    return undefined;
  }
  try {
    schema.validateSyncAt(field, values);
    return undefined;
  } catch (error) {
    if (error instanceof ValidationError) {
      return error.message;
    }
    throw error;
  }
}
