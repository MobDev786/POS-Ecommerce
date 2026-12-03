import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootStackParamList } from './types';

/**
 * Navigation from outside any screen — used by the dine-in link router, which
 * must react to a link before (or regardless of) which screen is showing.
 */
export const navigationRef = createNavigationContainerRef<RootStackParamList>();
