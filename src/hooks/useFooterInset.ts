import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bottomPadding } from '../utils/bottomPadding';

/**
 * Bottom padding for a docked footer.
 *
 * Where the device reserves space (the 3-button bar, a gesture bar) the footer
 * clears it with a gap, never flush on it. Where it reserves none, a button still needs room to breathe rather than
 * sitting on the screen edge, so there is a floor. One place to change it, so
 * every footer in the app keeps the same footing.
 */
export function useFooterInset(): number {
  const insets = useSafeAreaInsets();
  return bottomPadding(insets.bottom);
}
