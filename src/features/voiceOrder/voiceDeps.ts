import type { Product } from '../../types';
import { createMenuParser } from './menuMatcher';
import { createNativeSpeechSource } from './nativeSpeech';
import type { OrderParser, SpeechSource } from './voiceOrderTypes';

/**
 * The one place the screen gets its ears and its menu reader: the phone's
 * speech recognition (English or Maltese) and the restaurant's own menu.
 */
export const createSpeechSource = (): SpeechSource => createNativeSpeechSource();
export const createOrderParser = (menu: readonly Product[]): OrderParser => createMenuParser(menu);
