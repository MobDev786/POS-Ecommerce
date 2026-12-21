import type { Source } from 'react-native-fast-image';

/**
 * Whether AppImage shows the Buzztill logo instead of the picture: when the
 * API sent none (an empty uri), or the picture failed to load. Bundled art (a
 * require() number) is always there.
 */
export function showsBrandFallback(source: Source | number, failed: boolean): boolean {
  if (typeof source === 'number') {
    return false;
  }
  return failed || !(source.uri ?? '').trim();
}
