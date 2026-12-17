/**
 * Listening languages: English and Maltese for now. Maltese when the app is
 * in Maltese, English otherwise (Malta's other language).
 */
export const LISTEN_LOCALES = ['en-GB', 'mt-MT'] as const;
export type ListenLocale = (typeof LISTEN_LOCALES)[number];

export const listenLocale = (appLanguage: string | undefined): ListenLocale =>
  appLanguage === 'mt' ? 'mt-MT' : 'en-GB';
