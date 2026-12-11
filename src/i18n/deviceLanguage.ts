import { I18nManager, NativeModules } from 'react-native';

import { DEFAULT_LANG, SUPPORTED_LANGS } from './languages';

/** Older or alternative codes for languages the app offers under another code. */
const ALIASES: Record<string, string> = { nb: 'no', nn: 'no', iw: 'he', in: 'id' };

/** The app language for a device tag such as "de-DE", "en_US" or "zh-Hans-CN". */
export function matchLanguage(tag: string): string | null {
  const base = tag.split(/[-_]/)[0]?.toLowerCase() ?? '';
  const code = ALIASES[base] ?? base;
  return SUPPORTED_LANGS.includes(code) ? code : null;
}

/** The customer's own choice; else the first phone language offered; else English. */
export function pickStartLanguage(saved: string | null, deviceTags: readonly string[]): string {
  if (saved && SUPPORTED_LANGS.includes(saved)) {
    return saved;
  }
  for (const tag of deviceTags) {
    const code = matchLanguage(tag);
    if (code) {
      return code;
    }
  }
  return DEFAULT_LANG;
}

/** The phone's languages, most preferred first. */
export function deviceLanguageTags(): string[] {
  const tags: string[] = [];
  const fromAndroid = (I18nManager.getConstants?.() as { localeIdentifier?: string } | undefined)
    ?.localeIdentifier;
  if (fromAndroid) {
    tags.push(fromAndroid);
  }
  const fromIos = NativeModules.SettingsManager?.settings?.AppleLanguages as string[] | undefined;
  if (fromIos) {
    tags.push(...fromIos);
  }
  try {
    tags.push(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    // No Intl: the native tags are enough.
  }
  return [...new Set(tags.filter(Boolean))];
}
