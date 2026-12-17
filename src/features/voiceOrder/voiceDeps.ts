import { mockOrderParser } from './mockSpeech';
import { createNativeSpeechSource } from './nativeSpeech';
import type { OrderParser, SpeechSource } from './voiceOrderTypes';

/**
 * The one place the screen gets its ears and its menu reader: the phone's
 * speech recognition (English or Maltese) and, until Phase 3 matches the real
 * menu, the sample-menu parser.
 */
export const createSpeechSource = (): SpeechSource => createNativeSpeechSource();
export const createOrderParser = (_restaurantId: string): OrderParser => mockOrderParser;
