/**
 * Phone numbers as the web storefront handles them: a country picked from a
 * short list (Malta first), the digits typed after its code, and one
 * +<code><digits> string sent to the backend.
 */

export type PhoneCountry = { iso: string; code: string };

/** The web sign-up's list, in its order. */
export const PHONE_COUNTRIES: readonly PhoneCountry[] = [
  { iso: 'MT', code: '356' },
  { iso: 'IT', code: '39' },
  { iso: 'GB', code: '44' },
  { iso: 'IE', code: '353' },
  { iso: 'DE', code: '49' },
  { iso: 'FR', code: '33' },
  { iso: 'ES', code: '34' },
  { iso: 'TR', code: '90' },
  { iso: 'PK', code: '92' },
  { iso: 'IN', code: '91' },
  { iso: 'AE', code: '971' },
  { iso: 'US', code: '1' },
];

export const DEFAULT_COUNTRY: PhoneCountry = PHONE_COUNTRIES[0];

const REGIONAL_INDICATOR_A = 0x1f1e6;

/** The flag emoji for an ISO 3166 code: each letter becomes a regional indicator. */
export function flagEmoji(iso: string): string {
  return String.fromCodePoint(
    ...iso
      .toUpperCase()
      .split('')
      .map(letter => REGIONAL_INDICATOR_A + letter.charCodeAt(0) - 65),
  );
}

/**
 * The number to send: +<code><digits>, without the leading zeros people type
 * out of habit. A number typed with its own + code is kept as it is.
 */
export function joinPhone(code: string, typed: string): string {
  const text = typed.trim();
  if (text.startsWith('+')) {
    return `+${text.replace(/\D/g, '')}`;
  }
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  return digits ? `+${code}${digits}` : '';
}

/** The web's check: phone characters only, 6 to 15 digits. */
export function isValidPhone(phone: string): boolean {
  const text = phone.trim();
  if (!/^\+?[\d\s\-().]+$/.test(text)) {
    return false;
  }
  const digits = text.replace(/\D/g, '').length;
  return digits >= 6 && digits <= 15;
}

/** Longest code first, so +353 reads as Ireland rather than a +35x guess. */
const BY_CODE_LENGTH = [...PHONE_COUNTRIES].sort((a, b) => b.code.length - a.code.length);

/**
 * A saved number back into the field's two halves. A number from a country
 * not on the list stays whole in the digits half, + and all, so it is kept
 * as typed when sent again.
 */
export function splitPhone(phone: string): { country: PhoneCountry; local: string } {
  const text = phone.trim();
  if (!text.startsWith('+')) {
    return { country: DEFAULT_COUNTRY, local: text.replace(/\D/g, '') };
  }
  const digits = text.replace(/\D/g, '');
  const country = BY_CODE_LENGTH.find(candidate => digits.startsWith(candidate.code));
  if (!country) {
    return { country: DEFAULT_COUNTRY, local: `+${digits}` };
  }
  return { country, local: digits.slice(country.code.length) };
}

const ENGLISH_NAMES: Record<string, string> = {
  MT: 'Malta',
  IT: 'Italy',
  GB: 'United Kingdom',
  IE: 'Ireland',
  DE: 'Germany',
  FR: 'France',
  ES: 'Spain',
  TR: 'Türkiye',
  PK: 'Pakistan',
  IN: 'India',
  AE: 'United Arab Emirates',
  US: 'United States',
};

type RegionNames = { of: (iso: string) => string | undefined };

/** The phone's own country names in a language, where its Intl has them. */
function systemRegionNames(language: string): RegionNames {
  return new Intl.DisplayNames([language], { type: 'region' });
}

/**
 * A country's name for the picker: in the app's language when the phone can
 * name it, in English otherwise (Hermes builds without the data, for one).
 */
export function countryName(
  iso: string,
  language: string,
  regionNames: ((language: string) => RegionNames) | null = typeof Intl !== 'undefined' &&
  'DisplayNames' in Intl
    ? systemRegionNames
    : null,
): string {
  const english = ENGLISH_NAMES[iso] ?? iso;
  if (!regionNames) {
    return english;
  }
  try {
    const name = regionNames(language).of(iso);
    return name && name !== iso ? name : english;
  } catch {
    return english;
  }
}

/** What is wrong with the digits typed after a code, or null when they will do. */
export function phoneProblem(code: string, typed: string): 'required' | 'invalid' | null {
  if (!typed.trim()) {
    return 'required';
  }
  return isValidPhone(typed) && isValidPhone(joinPhone(code, typed)) ? null : 'invalid';
}
