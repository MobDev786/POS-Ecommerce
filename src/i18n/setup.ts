import i18n, { type BackendModule, type TOptions } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import appEn from './locales/app/en.json';
import { DEFAULT_LANG, SUPPORTED_LANGS } from './languages';
import { APP_LOCALE_LOADERS } from './appLocales';
import { LOCALE_LOADERS } from './locales';

/**
 * The strings, set up without anything native so plain logic and tests can
 * use them. ./locales holds the web's files, kept exactly as the web has
 * them; ./locales/app holds the app's own strings (under "app."), which the
 * web doesn't have, in every language (./appLocales). A key a language lacks
 * falls back to English.
 */
const unwrapModule = (module: unknown): object => {
  const loaded = module as { default?: object };
  return loaded.default ?? loaded;
};

const lazyLocales: BackendModule = {
  type: 'backend',
  init() {},
  read(language, _namespace, callback) {
    const load = LOCALE_LOADERS[language];
    if (!load) {
      callback(null, {}); // no file: every key falls back to English
      return;
    }
    try {
      const web = unwrapModule(load());
      const app = APP_LOCALE_LOADERS[language];
      callback(null, (app ? { ...web, app: unwrapModule(app()) } : web) as never);
    } catch (error) {
      callback(error as Error, null);
    }
  },
};

i18n
  .use(lazyLocales)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: { ...en, app: appEn } } },
    partialBundledLanguages: true,
    supportedLngs: SUPPORTED_LANGS,
    lng: DEFAULT_LANG,
    fallbackLng: DEFAULT_LANG,
    // React already escapes what it renders.
    interpolation: { escapeValue: false },
    returnNull: false,
    // Language files load synchronously (they ship with the app).
    initAsync: false,
  });

/** A string in the current language. Works anywhere, not only in components. */
export const t = (key: string, options: TOptions = {}): string => String(i18n.t(key, options as never));

export default i18n;
