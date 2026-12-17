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
  /** What they said about it ("No salt"); shown under the name. */
  note?: string;
  unitPrice: Money;
  quantity: number;
  /** The menu product; set once Phase 3 matches against the real menu. */
  productId?: ProductId;
};

export type SpeechError = 'noMatch' | 'noSpeech' | 'denied' | 'unavailable' | 'other';

export type SpeechListener = {
  /** What was heard so far; `final` once listening has ended. */
  onText: (text: string, final: boolean) => void;
  /** Loudness, 0 to 1, for the wave. */
  onLevel: (level: number) => void;
  onError: (error: SpeechError) => void;
};

/** Speech to text. Nothing is recorded or stored: only the words come back. */
export interface SpeechSource {
  start(listener: SpeechListener, locale: string): void;
  /** Stop listening and deliver what was heard as the final text. */
  stop(): void;
  /** Stop listening and deliver nothing. */
  abort(): void;
}

/** Turns what was said into menu items; may run on partial text too. */
export interface OrderParser {
  parse(text: string): VoiceItem[] | Promise<VoiceItem[]>;
}
