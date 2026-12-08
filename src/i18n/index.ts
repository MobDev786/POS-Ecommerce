import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager, NativeModules } from 'react-native';

import i18n from './setup';
import { deviceLanguageTags, pickStartLanguage } from './deviceLanguage';
import { directionChange } from './direction';

export { t } from './setup';

/** Where the customer's own choice is kept; without one the phone's language is used. */
const LANGUAGE_KEY = 'buzztill-language';
/** The language the app last restarted for, so a restart that didn't flip the layout isn't repeated. */
const RESTARTED_FOR_KEY = 'buzztill-language-restart';

// The phone's language straight away; restoreLanguage applies a saved choice.
i18n.changeLanguage(pickStartLanguage(null, deviceLanguageTags()));

/** Restarts the app so a new layout direction applies (Android: AppRestartModule). */
function restartApp() {
  NativeModules.AppRestart?.restart();
}

/**
 * Sets the layout direction for a language. React Native applies it only on
 * a restart, so the app restarts when it changes. Returns whether it will.
 */
async function applyDirection(language: string): Promise<boolean> {
  const change = directionChange(language, I18nManager.isRTL);
  if (!change) {
    await AsyncStorage.removeItem(RESTARTED_FOR_KEY).catch(() => {});
    return false;
  }
  const rtl = change === 'rtl';
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  // Already restarted for this language and the layout still reads the other
  // way: don't restart again (and again); the next launch will apply it.
  if ((await AsyncStorage.getItem(RESTARTED_FOR_KEY).catch(() => null)) === language) {
    return false;
  }
  await AsyncStorage.setItem(RESTARTED_FOR_KEY, language).catch(() => {});
  restartApp();
  return true;
}

/**
 * The customer's saved language, if any, applied before the app shows (the
 * splash waits for it). Also corrects the layout direction for it.
 */
export async function restoreLanguage(): Promise<void> {
  let saved: string | null = null;
  try {
    saved = await AsyncStorage.getItem(LANGUAGE_KEY);
  } catch {
    // Unreadable storage: keep the phone's language.
  }
  const language = pickStartLanguage(saved, deviceLanguageTags());
  if (language !== i18n.language) {
    await i18n.changeLanguage(language);
  }
  await applyDirection(language);
}

/**
 * Switch to a language the customer picked and remember it. Returns true when
 * the app is about to restart to change the layout direction.
 */
export async function chooseLanguage(language: string): Promise<boolean> {
  await AsyncStorage.setItem(LANGUAGE_KEY, language);
  await i18n.changeLanguage(language);
  return applyDirection(language);
}

export default i18n;
