import AsyncStorage from '@react-native-async-storage/async-storage';
import { createOfflineCache } from './offlineCache';

/** The app's saved pages, on the phone (see offlineCache). */
export const offlineCache = createOfflineCache(AsyncStorage);
