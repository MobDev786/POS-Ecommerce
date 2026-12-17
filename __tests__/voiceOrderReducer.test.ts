import {
  initialVoiceOrder,
  orderTotal,
  voiceOrderReducer,
  type VoiceOrderState,
} from '../src/features/voiceOrder/voiceOrderReducer';
import type { VoiceItem } from '../src/features/voiceOrder/voiceOrderTypes';

const burger: VoiceItem = { key: 'burger', name: 'Chicken burger', unitPrice: 950, quantity: 2 };
const fries: VoiceItem = { key: 'fries|no salt', name: 'Large fries', note: 'No salt', unitPrice: 350, quantity: 1 };
const lemonade: VoiceItem = { key: 'lemonade', name: 'Mint lemonade', unitPrice: 300, quantity: 2 };

const run = (state: VoiceOrderState, ...actions: Parameters<typeof voiceOrderReducer>[1][]) =>
  actions.reduce(voiceOrderReducer, state);

describe('voiceOrderReducer', () => {
  it('starts with the waiter arriving, then waits for the mic', () => {
    expect(initialVoiceOrder.phase).toBe('arriving');
    expect(run(initialVoiceOrder, { type: 'arrived' }).phase).toBe('idle');
  });

  it('listens, notes what it hears and reads the order back', () => {
    const state = run(
      initialVoiceOrder,
      { type: 'arrived' },
      { type: 'listen' },
      { type: 'heard', text: 'Two chicken burgers', items: [burger] },
    );
    expect(state.phase).toBe('listening');
    expect(state.transcript).toBe('Two chicken burgers');
    expect(state.heard).toEqual([burger]);

    const done = voiceOrderReducer(state, { type: 'finished', items: [burger, fries, lemonade] });
    expect(done.phase).toBe('review');
    expect(done.items).toEqual([burger, fries, lemonade]);
    expect(orderTotal(done.items)).toBe(2850);
  });

  it('says it missed it when nothing on the menu was heard', () => {
    const state = run(initialVoiceOrder, { type: 'arrived' }, { type: 'listen' }, { type: 'finished', items: [] });
    expect(state.phase).toBe('missed');
  });

  it('goes to missed when listening fails', () => {
    const state = run(initialVoiceOrder, { type: 'arrived' }, { type: 'listen' }, { type: 'failed' });
    expect(state.phase).toBe('missed');
  });

  it('keeps why listening failed, and forgets it on the next listen', () => {
    const denied = run(initialVoiceOrder, { type: 'arrived' }, { type: 'listen' }, { type: 'failed', reason: 'denied' });
    expect(denied.problem).toBe('denied');
    expect(voiceOrderReducer(denied, { type: 'listen' }).problem).toBeNull();
  });

  it('has no problem when nothing on the menu was heard', () => {
    const state = run(initialVoiceOrder, { type: 'arrived' }, { type: 'listen' }, { type: 'finished', items: [] });
    expect(state.problem).toBeNull();
  });

  it('Add more adds what is said next to the order under review', () => {
    const state = run(
      initialVoiceOrder,
      { type: 'arrived' },
      { type: 'listen' },
      { type: 'finished', items: [burger, fries] },
      { type: 'listen' },
      { type: 'finished', items: [{ ...burger, quantity: 1 }, lemonade] },
    );
    expect(state.phase).toBe('review');
    expect(state.items).toEqual([{ ...burger, quantity: 3 }, fries, lemonade]);
  });

  it('a fresh order after the review replaces nothing until it is said', () => {
    // Cancelling Add more keeps the order that was being reviewed.
    const state = run(
      initialVoiceOrder,
      { type: 'arrived' },
      { type: 'listen' },
      { type: 'finished', items: [burger] },
      { type: 'listen' },
      { type: 'cancel' },
    );
    expect(state.phase).toBe('review');
    expect(state.items).toEqual([burger]);
  });

  it('cancelling the first listen goes back to waiting', () => {
    const state = run(initialVoiceOrder, { type: 'arrived' }, { type: 'listen' }, { type: 'cancel' });
    expect(state.phase).toBe('idle');
    expect(state.transcript).toBe('');
  });

  it('a miss during Add more still returns to the order on cancel', () => {
    const state = run(
      initialVoiceOrder,
      { type: 'arrived' },
      { type: 'listen' },
      { type: 'finished', items: [burger] },
      { type: 'listen' },
      { type: 'failed' },
      { type: 'cancel' },
    );
    expect(state.phase).toBe('review');
    expect(state.items).toEqual([burger]);
  });

  it('changes a quantity up to 20', () => {
    let state = run(initialVoiceOrder, { type: 'arrived' }, { type: 'listen' }, { type: 'finished', items: [fries] });
    for (let i = 0; i < 25; i++) {
      state = voiceOrderReducer(state, { type: 'quantity', key: fries.key, delta: 1 });
    }
    expect(state.items[0].quantity).toBe(20);
  });

  it('takes an item off the order when its quantity reaches 0', () => {
    const state = run(
      initialVoiceOrder,
      { type: 'arrived' },
      { type: 'listen' },
      { type: 'finished', items: [burger, fries] },
      { type: 'quantity', key: fries.key, delta: -1 },
    );
    expect(state.phase).toBe('review');
    expect(state.items).toEqual([burger]);
  });

  it('removes a whole item at once', () => {
    const state = run(
      initialVoiceOrder,
      { type: 'arrived' },
      { type: 'listen' },
      { type: 'finished', items: [burger, fries] },
      { type: 'remove', key: burger.key },
    );
    expect(state.items).toEqual([fries]);
  });

  it('goes back to the start when the last item is removed', () => {
    const state = run(
      initialVoiceOrder,
      { type: 'arrived' },
      { type: 'listen' },
      { type: 'finished', items: [fries] },
      { type: 'remove', key: fries.key },
    );
    expect(state.phase).toBe('idle');
    expect(state.items).toEqual([]);
  });

  it('ignores events that do not fit the moment', () => {
    expect(voiceOrderReducer(initialVoiceOrder, { type: 'heard', text: 'x', items: [] })).toBe(initialVoiceOrder);
    expect(voiceOrderReducer(initialVoiceOrder, { type: 'finished', items: [burger] })).toBe(initialVoiceOrder);
  });
});

describe('what was said', () => {
  const listening = (state: VoiceOrderState) => run(state, { type: 'listen' });

  it('is kept with the order it made', () => {
    const state = run(
      { ...initialVoiceOrder, phase: 'idle' },
      { type: 'listen' },
      { type: 'finished', items: [burger], text: 'Two chicken burgers' },
    );
    expect(state.said).toEqual(['Two chicken burgers']);
  });

  it('Add more adds to it; a new order starts it again', () => {
    const first = run(
      { ...initialVoiceOrder, phase: 'idle' },
      { type: 'listen' },
      { type: 'finished', items: [burger], text: 'Two chicken burgers' },
    );
    const more = run(listening(first), { type: 'finished', items: [lemonade], text: 'and two mint lemonades' });
    expect(more.said).toEqual(['Two chicken burgers', 'and two mint lemonades']);

    const fresh = run(more, { type: 'remove', key: 'burger' }, { type: 'remove', key: 'lemonade' }, { type: 'listen' }, {
      type: 'finished',
      items: [fries],
      text: 'one large fries',
    });
    expect(fresh.said).toEqual(['one large fries']);
  });
});
