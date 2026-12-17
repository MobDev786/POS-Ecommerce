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

describe('did you mean', () => {
  const lamb: VoiceItem = { key: 'lamb', name: 'Lamb burger fries', unitPrice: 695, quantity: 1 };
  const cheese: VoiceItem = { key: 'cheese', name: 'Cheese burger', unitPrice: 700, quantity: 1 };
  const listening = run(initialVoiceOrder, { type: 'arrived' }, { type: 'listen' });

  it('reads the order back with what else it might have been', () => {
    const state = voiceOrderReducer(listening, { type: 'finished', items: [burger], suggestions: [lamb, cheese] });
    expect(state.phase).toBe('review');
    expect(state.suggestions).toEqual([lamb, cheese]);
  });

  it('with nothing found, misses it but still offers them', () => {
    const state = voiceOrderReducer(listening, { type: 'finished', items: [], suggestions: [lamb] });
    expect(state.phase).toBe('missed');
    expect(state.problem).toBeNull();
    expect(state.suggestions).toEqual([lamb]);
  });

  it('adds one picked on the review, and no longer offers it', () => {
    const state = run(listening, { type: 'finished', items: [burger], suggestions: [lamb, cheese] }, { type: 'pick', key: 'lamb' });
    expect(state.items).toEqual([burger, lamb]);
    expect(state.suggestions).toEqual([cheese]);
  });

  it('a pick after a miss makes it the order', () => {
    const state = run(listening, { type: 'finished', items: [], suggestions: [lamb, cheese] }, { type: 'pick', key: 'cheese' });
    expect(state.phase).toBe('review');
    expect(state.items).toEqual([cheese]);
    expect(state.suggestions).toEqual([lamb]);
  });

  it('a pick after a missed Add more joins the order', () => {
    const state = run(
      listening,
      { type: 'finished', items: [burger] },
      { type: 'listen' },
      { type: 'finished', items: [], suggestions: [lamb] },
      { type: 'pick', key: 'lamb' },
    );
    expect(state.phase).toBe('review');
    expect(state.items).toEqual([burger, lamb]);
    expect(state.adding).toBe(false);
  });

  it('does not offer a dish on the order under another id or spacing', () => {
    const lambOrdered = { ...lamb, productId: 'p-lamb' } as VoiceItem;
    const lambElsewhere = { ...lamb, key: 'p-lamb-2', productId: 'p-lamb-2', name: 'Lamb  burger fries' } as VoiceItem;
    const state = run(
      listening,
      { type: 'finished', items: [lambOrdered] },
      { type: 'listen' },
      { type: 'finished', items: [], suggestions: [lambElsewhere, cheese] },
    );
    expect(state.suggestions).toEqual([cheese]);
  });

  it('dismisses one without touching the order', () => {
    const offered = voiceOrderReducer(listening, { type: 'finished', items: [burger], suggestions: [lamb, cheese] });
    const state = voiceOrderReducer(offered, { type: 'dismiss', key: 'lamb' });
    expect(state.suggestions).toEqual([cheese]);
    expect(state.items).toEqual([burger]);
    expect(state.phase).toBe('review');
  });

  it('clears them all, and a miss stays a miss', () => {
    const offered = voiceOrderReducer(listening, { type: 'finished', items: [], suggestions: [lamb, cheese] });
    const state = voiceOrderReducer(offered, { type: 'dismissAll' });
    expect(state.suggestions).toEqual([]);
    expect(state.phase).toBe('missed');
    expect(state.items).toEqual([]);
  });

  it('forgets them when listening again or cancelling', () => {
    const offered = voiceOrderReducer(listening, { type: 'finished', items: [], suggestions: [lamb] });
    expect(voiceOrderReducer(offered, { type: 'listen' }).suggestions).toEqual([]);
    expect(voiceOrderReducer(offered, { type: 'cancel' }).suggestions).toEqual([]);
  });

  it('does not offer what is already on the order', () => {
    const lambOrdered = { ...lamb, productId: 'p-lamb' } as VoiceItem;
    const lambOffered = { ...lamb, key: 'p-lamb', productId: 'p-lamb' } as VoiceItem;
    const state = run(
      listening,
      { type: 'finished', items: [lambOrdered] },
      { type: 'listen' },
      { type: 'finished', items: [], suggestions: [lambOffered, cheese] },
    );
    expect(state.suggestions).toEqual([cheese]);
  });

  it('ignores a pick that is not on offer', () => {
    const state = voiceOrderReducer(listening, { type: 'finished', items: [burger], suggestions: [lamb] });
    expect(voiceOrderReducer(state, { type: 'pick', key: 'cheese' })).toBe(state);
  });
});
