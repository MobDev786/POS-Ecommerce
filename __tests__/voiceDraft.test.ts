import { clearVoiceDraft, readVoiceDraft, saveVoiceDraft, voiceDraftKey } from '../src/features/voiceOrder/voiceDraft';
import { initialVoiceOrder, resumeVoiceOrder } from '../src/features/voiceOrder/voiceOrderReducer';
import type { VoiceItem, VoiceOrderContext } from '../src/features/voiceOrder/voiceOrderTypes';
import type { MerchantId } from '../src/types';

const burger: VoiceItem = { key: 'burger', name: 'Chicken burger', unitPrice: 950, quantity: 2 };

const delivery: VoiceOrderContext = { type: 'delivery', restaurantId: 'r1' as MerchantId, restaurantName: 'R1' };
const table: VoiceOrderContext = {
  type: 'dineIn',
  restaurantId: 'r1' as MerchantId,
  restaurantName: 'R1',
  tableId: 7,
  tableLabel: 'Table 7',
};

describe('voice draft', () => {
  afterEach(() => {
    clearVoiceDraft(voiceDraftKey(delivery));
    clearVoiceDraft(voiceDraftKey(table));
  });

  it('keeps the order said for a restaurant after the screen closes', () => {
    saveVoiceDraft(voiceDraftKey(delivery), { items: [burger], said: ['Two chicken burgers'] });
    expect(readVoiceDraft(voiceDraftKey(delivery))).toEqual({ items: [burger], said: ['Two chicken burgers'] });
  });

  it('keeps delivery and a table at the same restaurant apart', () => {
    saveVoiceDraft(voiceDraftKey(delivery), { items: [burger], said: [] });
    expect(readVoiceDraft(voiceDraftKey(table))).toEqual({ items: [], said: [] });
  });

  it('forgets an empty order and a cleared one', () => {
    saveVoiceDraft(voiceDraftKey(delivery), { items: [burger], said: [] });
    saveVoiceDraft(voiceDraftKey(delivery), { items: [], said: ['x'] });
    expect(readVoiceDraft(voiceDraftKey(delivery))).toEqual({ items: [], said: [] });
    saveVoiceDraft(voiceDraftKey(table), { items: [burger], said: [] });
    clearVoiceDraft(voiceDraftKey(table));
    expect(readVoiceDraft(voiceDraftKey(table))).toEqual({ items: [], said: [] });
  });
});

describe('resumeVoiceOrder', () => {
  it('opens on the order already said, ready to review', () => {
    const state = resumeVoiceOrder({ items: [burger], said: ['Two chicken burgers'] });
    expect(state.phase).toBe('review');
    expect(state.items).toEqual([burger]);
    expect(state.said).toEqual(['Two chicken burgers']);
  });

  it('starts fresh with nothing said', () => {
    expect(resumeVoiceOrder({ items: [], said: [] })).toEqual(initialVoiceOrder);
  });
});
