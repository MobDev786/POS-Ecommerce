import { NativeSpeechSource, VOICE_EVENTS, type NativeVoiceModule } from '../src/features/voiceOrder/nativeSpeech';
import type { SpeechError, SpeechListener } from '../src/features/voiceOrder/voiceOrderTypes';

/** Stands in for the native module and its event emitter. */
class FakeNative implements NativeVoiceModule {
  started: string[] = [];
  hints: string[][] = [];
  stopped = 0;
  aborted = 0;
  private handlers = new Map<string, Set<(payload: unknown) => void>>();

  start(locale: string, hints: string[]) {
    this.started.push(locale);
    this.hints.push(hints);
  }
  stop() {
    this.stopped++;
  }
  abort() {
    this.aborted++;
  }

  addListener(event: string, handler: (payload: unknown) => void) {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler);
    this.handlers.set(event, set);
    return { remove: () => set.delete(handler) };
  }
  emit(event: string, payload: unknown) {
    this.handlers.get(event)?.forEach(handler => handler(payload));
  }
  listeners() {
    let n = 0;
    this.handlers.forEach(set => (n += set.size));
    return n;
  }
}

const flush = () => new Promise<void>(resolve => setImmediate(() => resolve()));

function record() {
  const texts: [string, boolean][] = [];
  const levels: number[] = [];
  const errors: SpeechError[] = [];
  const alternatives: string[][] = [];
  const listener: SpeechListener = {
    onText: (text, final, others) => {
      texts.push([text, final]);
      alternatives.push(others ?? []);
    },
    onLevel: level => levels.push(level),
    onError: error => errors.push(error),
  };
  return { listener, texts, levels, errors, alternatives };
}

function setup(micAllowed = true) {
  const native = new FakeNative();
  const source = new NativeSpeechSource({ native, events: native, askMic: () => Promise.resolve(micAllowed) });
  return { native, source, ...record() };
}

describe('NativeSpeechSource', () => {
  it('reports unavailable when the native module is missing', async () => {
    const { listener, errors } = record();
    new NativeSpeechSource({ native: null, events: null, askMic: () => Promise.resolve(true) }).start(listener, 'en-GB');
    await flush();
    expect(errors).toEqual(['unavailable']);
  });

  it('reports denied and does not listen when the mic is refused', async () => {
    const { native, source, listener, errors } = setup(false);
    source.start(listener, 'en-GB');
    await flush();
    expect(errors).toEqual(['denied']);
    expect(native.started).toEqual([]);
  });

  it('listens in the locale and passes on text and level', async () => {
    const { native, source, listener, texts, levels } = setup();
    source.start(listener, 'en-GB');
    await flush();
    expect(native.started).toEqual(['en-GB']);
    native.emit(VOICE_EVENTS.level, { level: 0.4 });
    native.emit(VOICE_EVENTS.text, { text: 'two chicken', final: false });
    native.emit(VOICE_EVENTS.text, { text: 'two chicken burgers', final: true });
    expect(levels).toEqual([0.4]);
    expect(texts).toEqual([
      ['two chicken', false],
      ['two chicken burgers', true],
    ]);
  });

  it('gives the recogniser the menu names to listen for', async () => {
    const { native, source, listener } = setup();
    source.start(listener, 'en-GB', ['Chicken Burger Fries', 'Large Salad']);
    await flush();
    expect(native.hints).toEqual([['Chicken Burger Fries', 'Large Salad']]);
  });

  it('passes on the recogniser\'s other guesses with the final text', async () => {
    const { native, source, listener, texts, alternatives } = setup();
    source.start(listener, 'en-GB');
    await flush();
    native.emit(VOICE_EVENTS.text, { text: 'one price', final: true, alternatives: ['one fries', 7, 'one prize'] });
    expect(texts).toEqual([['one price', true]]);
    expect(alternatives).toEqual([['one fries', 'one prize']]);
  });

  it('stops listening to events after the final text', async () => {
    const { native, source, listener, texts } = setup();
    source.start(listener, 'en-GB');
    await flush();
    native.emit(VOICE_EVENTS.text, { text: 'fries', final: true });
    native.emit(VOICE_EVENTS.text, { text: 'late', final: false });
    expect(texts).toEqual([['fries', true]]);
    expect(native.listeners()).toBe(0);
  });

  it('maps native error codes, unknown ones to other', async () => {
    const first = setup();
    first.source.start(first.listener, 'en-GB');
    await flush();
    first.native.emit(VOICE_EVENTS.error, { code: 'noSpeech' });
    expect(first.errors).toEqual(['noSpeech']);

    const second = setup();
    second.source.start(second.listener, 'en-GB');
    await flush();
    second.native.emit(VOICE_EVENTS.error, { code: 'somethingNew' });
    expect(second.errors).toEqual(['other']);
  });

  it('falls back to English when Maltese is not available', async () => {
    const { native, source, listener, errors } = setup();
    source.start(listener, 'mt-MT');
    await flush();
    native.emit(VOICE_EVENTS.error, { code: 'unavailable' });
    expect(errors).toEqual([]);
    expect(native.started).toEqual(['mt-MT', 'en-GB']);
  });

  it('reports unavailable when English is not available either', async () => {
    const { native, source, listener, errors } = setup();
    source.start(listener, 'mt-MT');
    await flush();
    native.emit(VOICE_EVENTS.error, { code: 'unavailable' });
    native.emit(VOICE_EVENTS.error, { code: 'unavailable' });
    expect(errors).toEqual(['unavailable']);
  });

  it('asks the native side to stop on stop', async () => {
    const { native, source, listener } = setup();
    source.start(listener, 'en-GB');
    await flush();
    source.stop();
    expect(native.stopped).toBe(1);
  });

  it('abort silences everything that comes after', async () => {
    const { native, source, listener, texts, errors } = setup();
    source.start(listener, 'en-GB');
    await flush();
    source.abort();
    native.emit(VOICE_EVENTS.text, { text: 'late', final: true });
    native.emit(VOICE_EVENTS.error, { code: 'other' });
    expect(native.aborted).toBe(1);
    expect(texts).toEqual([]);
    expect(errors).toEqual([]);
  });

  it('abort before the mic answer means it never starts', async () => {
    const { native, source, listener, errors } = setup();
    source.start(listener, 'en-GB');
    source.abort();
    await flush();
    expect(native.started).toEqual([]);
    expect(errors).toEqual([]);
  });
});
