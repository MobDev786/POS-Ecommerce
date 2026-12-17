import type { VoiceItem, VoiceOrderContext } from './voiceOrderTypes';

/**
 * The order said by voice, kept while the voice screen is closed (to look at
 * the menu, say) so it is still there when it opens again. In memory only:
 * nothing is stored on the phone. Added to the cart, it is cleared.
 */
export type VoiceDraft = { items: VoiceItem[]; said: string[] };

const EMPTY: VoiceDraft = { items: [], said: [] };
const drafts = new Map<string, VoiceDraft>();

/** One draft per restaurant, and per table when ordering at one. */
export const voiceDraftKey = (context: VoiceOrderContext): string =>
  context.type === 'dineIn' ? `dineIn:${context.restaurantId}:${context.tableId}` : `delivery:${context.restaurantId}`;

export const readVoiceDraft = (key: string): VoiceDraft => drafts.get(key) ?? EMPTY;

export function saveVoiceDraft(key: string, { items, said }: VoiceDraft): void {
  if (items.length > 0) {
    drafts.set(key, { items: [...items], said: [...said] });
  } else {
    drafts.delete(key);
  }
}

export const clearVoiceDraft = (key: string): void => {
  drafts.delete(key);
};
