import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';

/**
 * App strings, keyed as on the web (callWaiter.*, …) so its locale files can
 * be dropped in beside English. Imported once, for its side effect, by App.
 */
export const resources = { en: { translation: en } } as const;

i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  // React already escapes what it renders.
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
