import { createVoiceSession } from '../src/features/voiceOrder/voiceSession';
import { initialVoiceOrder, voiceOrderReducer, type VoiceOrderState } from '../src/features/voiceOrder/voiceOrderReducer';
import type { OrderParser, SpeechListener, SpeechSource, VoiceItem } from '../src/features/voiceOrder/voiceOrderTypes';
import { mockOrderParser } from '../src/features/voiceOrder/mockSpeech';

/** A source the test speaks through. */
class FakeSource implements SpeechSource {
  listener: SpeechListener | null = null;
  locale = '';
  hints: readonly string[] = [];
  aborted = 0;
  start(listener: SpeechListener, locale: string, hints: readonly string[] = []) {
    this.listener = listener;
    this.locale = locale;
    this.hints = hints;
  }
  stop() {
    this.listener?.onText('two chicken burgers', true);
  }
  abort() {
    this.aborted++;
    this.listener = null;
  }
}

const flush = () => new Promise<void>(resolve => setImmediate(() => resolve()));
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function setup(holdMs = 0, parser: OrderParser = mockOrderParser) {
  let state: VoiceOrderState = { ...initialVoiceOrder, phase: 'idle' };
  const levels: number[] = [];
  const source = new FakeSource();
  const session = createVoiceSession({
    source,
    parser,
    locale: () => 'en-GB',
    hints: () => ['Chicken burger', 'Large fries'],
    dispatch: action => {
      state = voiceOrderReducer(state, action);
    },
    onLevel: level => levels.push(level),
    holdMs,
  });
  return { source, session, levels, state: () => state };
}

describe('createVoiceSession', () => {
  it('listens in the given language and reads back what was said', async () => {
    const { source, session, state } = setup();
    session.listen();
    expect(state().phase).toBe('listening');
    expect(source.locale).toBe('en-GB');

    source.listener!.onText('Two chicken burgers, one large fries', false);
    await flush();
    expect(state().heard.map(i => i.name)).toEqual(['Chicken burger', 'Large fries']);

    source.listener!.onLevel(0.7);
    source.listener!.onText('Two chicken burgers, one large fries', true);
    await flush();
    expect(state().phase).toBe('review');
  });

  describe('did you mean', () => {
    const lamb: VoiceItem = { key: 'lamb', name: 'Lamb burger fries', unitPrice: 695, quantity: 1 };
    const asked: string[] = [];
    const parser: OrderParser = {
      parse: text => mockOrderParser.parse(text),
      suggest: text => {
        asked.push(text);
        return text.includes('lam') ? [lamb] : [];
      },
    };
    beforeEach(() => {
      asked.length = 0;
    });

    it('offers what it might have been with the order, for the words it settled on', async () => {
      const { source, session, state } = setup(0, parser);
      session.listen();
      source.listener!.onText('two chicken burgers and a lam burger', false);
      await flush();
      expect(asked).toEqual([]);
      source.listener!.onText('two chicken burgers and a lam burger', true);
      await flush();
      expect(state().phase).toBe('review');
      expect(state().suggestions).toEqual([lamb]);
      expect(asked).toEqual(['two chicken burgers and a lam burger']);
    });

    it('with nothing on the menu, offers them at once', async () => {
      const { source, session, state } = setup(40, parser);
      session.listen();
      source.listener!.onText('a lam sandwich', true);
      await flush();
      expect(state().phase).toBe('missed');
      expect(state().suggestions).toEqual([lamb]);
    });

    it('a parser without suggestions offers none', async () => {
      const { source, session, state } = setup();
      session.listen();
      source.listener!.onText('two chicken burgers', true);
      await flush();
      expect(state().suggestions).toEqual([]);
    });
  });

  it('gives the source the menu names to listen for', () => {
    const { source, session } = setup();
    session.listen();
    expect(source.hints).toEqual(['Chicken burger', 'Large fries']);
  });

  it('shows the complete words where it listened, then the order', async () => {
    const { source, session, state } = setup(40);
    session.listen();
    source.listener!.onText('Two chicken', false);
    source.listener!.onText('Two chicken burgers', true);
    await flush();
    expect(state().phase).toBe('listening');
    expect(state().transcript).toBe('Two chicken burgers');
    expect(state().heard.map(item => item.name)).toEqual(['Chicken burger']);
    await wait(60);
    expect(state().phase).toBe('review');
  });

  it('cancel while the words show drops the order', async () => {
    const { source, session, state } = setup(40);
    session.listen();
    source.listener!.onText('Two chicken burgers', true);
    await flush();
    session.cancel();
    await wait(60);
    expect(state().phase).toBe('idle');
    expect(state().items).toEqual([]);
  });

  it('nothing on the menu: says so at once', async () => {
    const { source, session, state } = setup(40);
    session.listen();
    source.listener!.onText('hello there', true);
    await flush();
    expect(state().phase).toBe('missed');
  });

  it('takes the guess that fits the menu when the best one does not', async () => {
    const { source, session, state } = setup(40);
    session.listen();
    source.listener!.onText('two chicken burgers and one large price', true, [
      'two chicken burgers and one large fries',
      'two chicken burgers and one large prize',
    ]);
    await flush();
    expect(state().transcript).toBe('two chicken burgers and one large fries');
    await wait(60);
    expect(state().items.map(item => item.name)).toEqual(['Chicken burger', 'Large fries']);
  });

  it('between guesses that find the same items, takes the one with more menu words', async () => {
    const { source, session, state } = setup(40);
    session.listen();
    source.listener!.onText('one chicken burger price', true, ['one chicken burger fries']);
    await flush();
    expect(state().transcript).toBe('one chicken burger fries');
  });

  it('keeps the best guess when the others fit no better', async () => {
    const { source, session, state } = setup(40);
    session.listen();
    source.listener!.onText('Two chicken burgers', true, ['Two chicken burger']);
    await flush();
    expect(state().transcript).toBe('Two chicken burgers');
  });

  it('Done stops listening and keeps what was heard', async () => {
    const { session, state } = setup();
    session.listen();
    session.done();
    await flush();
    expect(state().phase).toBe('review');
    expect(state().items[0].quantity).toBe(2);
  });

  it('cancel aborts the source', () => {
    const { source, session, state } = setup();
    session.listen();
    session.cancel();
    expect(source.aborted).toBe(1);
    expect(state().phase).toBe('idle');
  });

  it('a speech error is a miss', () => {
    const { source, session, state } = setup();
    session.listen();
    source.listener!.onError('noSpeech');
    expect(state().phase).toBe('missed');
  });

  it('ignores a late partial that resolves after the final', async () => {
    const { source, session, state } = setup();
    session.listen();
    source.listener!.onText('Two chicken burgers, one large fries', true);
    source.listener!.onText('Two', false);
    await flush();
    expect(state().phase).toBe('review');
  });

  it('forwards loudness to the wave and drops it to 0 when listening ends', async () => {
    const { source, session, levels } = setup();
    session.listen();
    source.listener!.onLevel(0.6);
    source.listener!.onText('Two chicken burgers', true);
    await flush();
    expect(levels).toEqual([0.6, 0]);
  });

  it('passes on why listening failed', () => {
    const { source, session, state } = setup();
    session.listen();
    source.listener!.onError('denied');
    expect(state().phase).toBe('missed');
    expect(state().problem).toBe('denied');
  });

  it('dispose aborts and ignores anything after', async () => {
    const { source, session, state } = setup();
    session.listen();
    const listener = source.listener!;
    session.dispose();
    listener.onText('Two chicken burgers', true);
    await flush();
    expect(state().phase).toBe('listening');
    expect(source.aborted).toBe(1);
  });
});
