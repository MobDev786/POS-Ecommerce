import type { MerchantId, ProductId } from '../../types';
import type { Money } from '../../utils/format';

/** Where the voice order is for: one screen serves delivery and the table. */
export type VoiceOrderContext =
  | { type: 'delivery'; restaurantId: MerchantId; restaurantName: string; addressLabel?: string }
  | { type: 'dineIn'; restaurantId: MerchantId; restaurantName: string; tableId: number; tableLabel: string };

/** One thing the customer asked for, as the waiter writes it down. */
export type VoiceItem = {
  /** Same key, same line: "Add more" adds to its quantity. */
  key: string;
  name: string;
  /** What they said about it ("No salt"), as they said it; shown under the name and sent to the kitchen. */
  note?: string;
  /** What they asked to leave out, normalised ("salt"); matched against the recipe's ingredients. */
  removals?: string[];
  unitPrice: Money;
  quantity: number;
  /** The menu product it was matched to. */
  productId?: ProductId;
};

export type SpeechError = 'noMatch' | 'noSpeech' | 'denied' | 'unavailable' | 'other';

export type SpeechListener = {
  /**
   * What was heard so far; `final` once listening has ended. With the final
   * text may come the recogniser's other guesses, best first.
   */
  onText: (text: string, final: boolean, alternatives?: string[]) => void;
  /** Loudness, 0 to 1, for the wave. */
  onLevel: (level: number) => void;
  onError: (error: SpeechError) => void;
};

/** Speech to text. Nothing is recorded or stored: only the words come back. */
export interface SpeechSource {
  /** `hints`: the menu's names, so the recogniser expects them ("fries", not "price"). */
  start(listener: SpeechListener, locale: string, hints?: readonly string[]): void;
  /** Stop listening and deliver what was heard as the final text. */
  stop(): void;
  /** Stop listening and deliver nothing. */
  abort(): void;
}

/** Turns what was said into menu items; may run on partial text too. */
export interface OrderParser {
  parse(text: string): VoiceItem[] | Promise<VoiceItem[]>;
  /** "Did you mean…?": menu items close to what was said that matched nothing, ready to add. */
  suggest?(text: string): VoiceItem[] | Promise<VoiceItem[]>;
}
