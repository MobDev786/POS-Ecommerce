import { isRtl } from './languages';

/**
 * The layout direction a language needs when the app's layout currently reads
 * the other way, or null when it already reads the right way. React Native
 * only changes direction on a restart.
 */
export function directionChange(language: string, layoutIsRtl: boolean): 'rtl' | 'ltr' | null {
  const wantsRtl = isRtl(language);
  if (wantsRtl === layoutIsRtl) {
    return null;
  }
  return wantsRtl ? 'rtl' : 'ltr';
}
