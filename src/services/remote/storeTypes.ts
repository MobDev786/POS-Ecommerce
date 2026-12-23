import AsyncStorage from '@react-native-async-storage/async-storage';
import { createStoreTypes } from './storeTypeRegistry';

/** The stores' business types, on the phone (see storeTypeRegistry). */
export const storeTypes = createStoreTypes(AsyncStorage);
