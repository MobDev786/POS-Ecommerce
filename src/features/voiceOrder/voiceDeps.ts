import { MockSpeechSource, mockOrderParser } from './mockSpeech';
import type { OrderParser, SpeechSource } from './voiceOrderTypes';

/**
 * The one place the screen gets its ears and its menu reader. Phase 1 uses
 * the stand-ins; Phase 2 swaps in speech recognition, Phase 3 the menu parser.
 */
export const createSpeechSource = (): SpeechSource => new MockSpeechSource();
export const createOrderParser = (_restaurantId: string): OrderParser => mockOrderParser;
