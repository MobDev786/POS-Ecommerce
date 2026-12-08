/**
 * Every language the app offers, as on the web (src/i18n/languages.js there):
 * one list for the picker, the layout direction and the text files in
 * ./locales/<code>.json.
 *
 * code:    the app's code, also the locale file's name
 * native:  the name in the language itself (what the picker shows first)
 * english: the English name (picker search, second line)
 * rtl:     written right to left
 *
 * To add a language: add a line here, its file in ./locales and its loader in
 * ./locales.ts.
 */
export type Language = { code: string; native: string; english: string; rtl?: boolean };

export const LANGUAGES: readonly Language[] = [
  { code: 'en', native: 'English', english: 'English' },
  { code: 'sq', native: 'Shqip', english: 'Albanian' },
  { code: 'am', native: 'አማርኛ', english: 'Amharic' },
  { code: 'ar', native: 'العربية', english: 'Arabic', rtl: true },
  { code: 'hy', native: 'Հայերեն', english: 'Armenian' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali' },
  { code: 'bg', native: 'Български', english: 'Bulgarian' },
  { code: 'zh', native: '中文', english: 'Chinese' },
  { code: 'hr', native: 'Hrvatski', english: 'Croatian' },
  { code: 'cs', native: 'Čeština', english: 'Czech' },
  { code: 'da', native: 'Dansk', english: 'Danish' },
  { code: 'nl', native: 'Nederlands', english: 'Dutch' },
  { code: 'et', native: 'Eesti', english: 'Estonian' },
  { code: 'fi', native: 'Suomi', english: 'Finnish' },
  { code: 'fr', native: 'Français', english: 'French' },
  { code: 'ka', native: 'ქართული', english: 'Georgian' },
  { code: 'de', native: 'Deutsch', english: 'German' },
  { code: 'el', native: 'Ελληνικά', english: 'Greek' },
  { code: 'he', native: 'עברית', english: 'Hebrew', rtl: true },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' },
  { code: 'hu', native: 'Magyar', english: 'Hungarian' },
  { code: 'is', native: 'Íslenska', english: 'Icelandic' },
  { code: 'id', native: 'Bahasa Indonesia', english: 'Indonesian' },
  { code: 'ga', native: 'Gaeilge', english: 'Irish' },
  { code: 'it', native: 'Italiano', english: 'Italian' },
  { code: 'ja', native: '日本語', english: 'Japanese' },
  { code: 'ko', native: '한국어', english: 'Korean' },
  { code: 'lv', native: 'Latviešu', english: 'Latvian' },
  { code: 'lt', native: 'Lietuvių', english: 'Lithuanian' },
  { code: 'lb', native: 'Lëtzebuergesch', english: 'Luxembourgish' },
  { code: 'mk', native: 'Македонски', english: 'Macedonian' },
  { code: 'ms', native: 'Bahasa Melayu', english: 'Malay' },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam' },
  { code: 'mt', native: 'Malti', english: 'Maltese' },
  { code: 'no', native: 'Norsk', english: 'Norwegian' },
  { code: 'fa', native: 'فارسی', english: 'Persian', rtl: true },
  { code: 'pl', native: 'Polski', english: 'Polish' },
  { code: 'pt', native: 'Português', english: 'Portuguese' },
  { code: 'ro', native: 'Română', english: 'Romanian' },
  { code: 'ru', native: 'Русский', english: 'Russian' },
  { code: 'sr', native: 'Српски', english: 'Serbian' },
  { code: 'sk', native: 'Slovenčina', english: 'Slovak' },
  { code: 'sl', native: 'Slovenščina', english: 'Slovenian' },
  { code: 'es', native: 'Español', english: 'Spanish' },
  { code: 'sv', native: 'Svenska', english: 'Swedish' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil' },
  { code: 'th', native: 'ไทย', english: 'Thai' },
  { code: 'tr', native: 'Türkçe', english: 'Turkish' },
  { code: 'uk', native: 'Українська', english: 'Ukrainian' },
  { code: 'ur', native: 'اردو', english: 'Urdu', rtl: true },
  { code: 'vi', native: 'Tiếng Việt', english: 'Vietnamese' },
];

export const DEFAULT_LANG = 'en';
export const SUPPORTED_LANGS = LANGUAGES.map(language => language.code);

const BY_CODE = new Map(LANGUAGES.map(language => [language.code, language]));

export const languageInfo = (code: string): Language | null => BY_CODE.get(code) ?? null;

export const isRtl = (code: string) => Boolean(BY_CODE.get(code)?.rtl);
