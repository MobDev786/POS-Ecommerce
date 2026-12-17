import type { OrderParser, SpeechListener, SpeechSource, VoiceItem } from './voiceOrderTypes';

/**
 * Phase 1 stand-ins: a "customer" who says the sample order, and a parser
 * that knows the three things in it. Phase 2 swaps the source for the
 * phone's speech recognition, Phase 3 the parser for the restaurant's menu.
 */
export const SAMPLE_ORDER = 'Two chicken burgers, one large fries with no salt, and two mint lemonades';

const WORD_MS = 330;
/** A breath after the last word before the listener hears the end. */
const END_MS = 700;
const LEVEL_MS = 90;

export class MockSpeechSource implements SpeechSource {
  private timers: ReturnType<typeof setTimeout>[] = [];
  private level: ReturnType<typeof setInterval> | null = null;
  private listener: SpeechListener | null = null;
  private said = '';

  start(listener: SpeechListener, _locale: string): void {
    this.abort();
    this.listener = listener;
    this.said = '';
    const words = SAMPLE_ORDER.split(' ');
    // A short pause first, as people take a moment before they speak.
    words.forEach((word, i) => {
      this.timers.push(
        setTimeout(() => {
          this.said = this.said ? `${this.said} ${word}` : word;
          this.listener?.onText(this.said, false);
        }, 600 + i * WORD_MS),
      );
    });
    this.timers.push(setTimeout(() => this.stop(), 600 + words.length * WORD_MS + END_MS));
    let tick = 0;
    this.level = setInterval(() => {
      tick++;
      // Louder on words, softer between them; never quite still.
      this.listener?.onLevel(0.45 + 0.45 * Math.abs(Math.sin(tick * 0.9)));
    }, LEVEL_MS);
  }

  stop(): void {
    const listener = this.listener;
    const said = this.said;
    this.clear();
    listener?.onText(said, true);
  }

  abort(): void {
    this.clear();
  }

  private clear() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    if (this.level) {
      clearInterval(this.level);
      this.level = null;
    }
    this.listener = null;
  }
}

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

type SampleDish = { key: string; name: string; unitPrice: number; pattern: RegExp; notes?: Record<string, RegExp> };

const SAMPLE_MENU: SampleDish[] = [
  { key: 'chicken-burger', name: 'Chicken burger', unitPrice: 950, pattern: /chicken burgers?/ },
  {
    key: 'large-fries',
    name: 'Large fries',
    unitPrice: 350,
    pattern: /large fries/,
    notes: { 'No salt': /^\s*with no salt/ },
  },
  { key: 'mint-lemonade', name: 'Mint lemonade', unitPrice: 300, pattern: /mint lemonades?/ },
];

/** Knows only the sample order's dishes: enough to drive the screens. */
export const mockOrderParser: OrderParser = {
  parse(text: string): VoiceItem[] {
    const said = text.toLowerCase();
    const items: { at: number; item: VoiceItem }[] = [];
    for (const dish of SAMPLE_MENU) {
      const match = dish.pattern.exec(said);
      if (!match) {
        continue;
      }
      const before = said.slice(0, match.index).trim().split(/[\s,]+/);
      const word = before[before.length - 1] ?? '';
      const quantity = NUMBERS[word] ?? (Number(word) > 0 ? Number(word) : 1);
      const after = said.slice(match.index + match[0].length);
      const note = Object.entries(dish.notes ?? {}).find(([, re]) => re.test(after))?.[0];
      items.push({
        at: match.index,
        item: { key: note ? `${dish.key}|${note}` : dish.key, name: dish.name, note, unitPrice: dish.unitPrice, quantity },
      });
    }
    return items.sort((a, b) => a.at - b.at).map(({ item }) => item);
  },
};
