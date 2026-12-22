import { spacing } from '../theme';

/** The gap a docked button keeps above the system's navigation or gesture bar. */
export const ABOVE_SYSTEM_BAR = spacing.md;

/**
 * Bottom padding under a docked button or sheet: clear of what the system
 * reserves (the 3-button bar, a gesture bar) with a gap above it, so the
 * button never sits flush on the bar; where nothing is reserved, the floor.
 */
export function bottomPadding(inset: number, floor: number = spacing.xxxl): number {
  return Math.max(inset + ABOVE_SYSTEM_BAR, floor);
}
