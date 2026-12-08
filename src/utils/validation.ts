/**
 * Reusable field rules. Kept as plain functions so they compose into any
 * form's schema and can be unit tested without rendering anything.
 *
 * Each rule takes the key of its whole message, not a field name to glue into
 * an English sentence, and reads it when it runs, so a schema built once
 * still answers in whichever language is chosen.
 */
import { t } from '../i18n/setup';

// Deliberately permissive: the server is the real authority on deliverability,
// and over-strict client regexes reject valid addresses.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const required =
  (messageKey: string) =>
  (value: unknown): string | undefined =>
    String(value ?? '').trim().length === 0 ? t(messageKey) : undefined;

export const email = (value: unknown): string | undefined => {
  const text = String(value ?? '').trim();
  if (text.length === 0) {
    return t('login.enterEmail');
  }
  return EMAIL_PATTERN.test(text) ? undefined : t('signupFlow.emailInvalid');
};

export const minLength =
  (length: number, messageKey: string) =>
  (value: unknown): string | undefined =>
    String(value ?? '').length < length ? t(messageKey, { count: length }) : undefined;

export const phoneNumber = (value: unknown): string | undefined => {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 0) {
    return t('app.form.phoneRequired');
  }
  return digits.length >= 8 ? undefined : t('app.form.phoneInvalid');
};

/** For a confirm field: fails unless it equals the value it confirms. */
export const matches =
  <TValues extends Record<string, unknown>>(field: keyof TValues, requiredKey: string, mismatchKey: string) =>
  (value: unknown, values: TValues): string | undefined => {
    const text = String(value ?? '');
    if (text.length === 0) {
      return t(requiredKey);
    }
    return text === String(values[field] ?? '') ? undefined : t(mismatchKey);
  };

/** Runs rules in order and returns the first failure. */
export const compose =
  <T>(...rules: ((value: T) => string | undefined)[]) =>
  (value: T): string | undefined => {
    for (const rule of rules) {
      const message = rule(value);
      if (message) {
        return message;
      }
    }
    return undefined;
  };

export type PasswordStrength = 0 | 1 | 2 | 3 | 4;

/**
 * Scores a password 0-4 for the strength meter. Length carries the most
 * weight because it matters more than character classes in practice.
 */
export const scorePassword = (password: string): PasswordStrength => {
  if (password.length === 0) {
    return 0;
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 4) as PasswordStrength;
};

const STRENGTH_LEVEL: Record<Exclude<PasswordStrength, 0>, string> = {
  1: 'signupFlow.strength.weak',
  2: 'signupFlow.strength.fair',
  3: 'signupFlow.strength.good',
  4: 'signupFlow.strength.strong',
};

/** "Strength: Good", as the web says it; nothing before anything is typed. */
export const passwordStrengthLabel = (score: PasswordStrength): string =>
  score === 0 ? '' : t('signupFlow.strength.label', { level: t(STRENGTH_LEVEL[score]) });
