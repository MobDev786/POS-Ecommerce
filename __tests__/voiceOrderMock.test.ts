import { mockOrderParser, MockSpeechSource, SAMPLE_ORDER } from '../src/features/voiceOrder/mockSpeech';
import { orderTotal } from '../src/features/voiceOrder/voiceOrderReducer';
import { listenLocale } from '../src/features/voiceOrder/speechLocale';
import type { VoiceItem } from '../src/features/voiceOrder/voiceOrderTypes';

describe('mockOrderParser', () => {
  it('reads the sample order as three items worth 28.50', () => {
    const items = mockOrderParser.parse(SAMPLE_ORDER) as VoiceItem[];
    expect(items.map(i => [i.name, i.note, i.quantity, i.unitPrice])).toEqual([
      ['Chicken burger', undefined, 2, 950],
      ['Large fries', 'No salt', 1, 350],
      ['Mint lemonade', undefined, 2, 300],
    ]);
    expect(orderTotal(items)).toBe(2850);
  });

  it('only notes an item once its name is complete', () => {
    const items = mockOrderParser.parse('Two chicken burgers, one large') as unknown[];
    expect(items).toHaveLength(1);
  });

  it('hears nothing in unrelated words', () => {
    expect(mockOrderParser.parse('hello there')).toEqual([]);
  });
});

describe('MockSpeechSource', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const listener = () => ({ onText: jest.fn(), onLevel: jest.fn(), onError: jest.fn() });

  it('speaks the sample order word by word, then ends with it', () => {
    const source = new MockSpeechSource();
    const l = listener();
    source.start(l, 'en-GB');
    jest.advanceTimersByTime(1000);
    expect(l.onText).toHaveBeenCalled();
    expect(l.onText.mock.calls.every(([, final]) => !final)).toBe(true);
    jest.advanceTimersByTime(20000);
    expect(l.onText).toHaveBeenLastCalledWith(SAMPLE_ORDER, true);
    expect(l.onLevel).toHaveBeenCalled();
  });

  it('stop ends with what was heard so far', () => {
    const source = new MockSpeechSource();
    const l = listener();
    source.start(l, 'en-GB');
    jest.advanceTimersByTime(1200);
    source.stop();
    const [text, final] = l.onText.mock.calls[l.onText.mock.calls.length - 1];
    expect(final).toBe(true);
    expect(SAMPLE_ORDER.startsWith(text)).toBe(true);
    jest.advanceTimersByTime(20000);
    expect(l.onText.mock.calls.filter(([, f]) => f)).toHaveLength(1);
  });

  it('abort delivers nothing more', () => {
    const source = new MockSpeechSource();
    const l = listener();
    source.start(l, 'en-GB');
    source.abort();
    jest.advanceTimersByTime(20000);
    expect(l.onText).not.toHaveBeenCalled();
  });
});

describe('listenLocale', () => {
  it('listens in Maltese when the app is in Maltese', () => {
    expect(listenLocale('mt')).toBe('mt-MT');
  });

  it('listens in English for every other language', () => {
    expect(listenLocale('en')).toBe('en-GB');
    expect(listenLocale('de')).toBe('en-GB');
    expect(listenLocale(undefined)).toBe('en-GB');
  });
});
