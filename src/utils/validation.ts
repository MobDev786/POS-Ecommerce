/**
 * The password-strength meter's scoring. The forms' rules themselves are Yup
 * schemas, in validationSchema.ts.
 */
import { t } from '../i18n/setup';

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
